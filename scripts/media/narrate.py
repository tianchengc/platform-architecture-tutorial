"""Render conversational narration and timed lecture cues with local Kokoro."""
import argparse
from concurrent.futures import ProcessPoolExecutor, as_completed
import hashlib
import json
import os
from pathlib import Path
import re
import wave

import numpy as np

SPEAKER_IDS = {"Maya": 3, "Rowan": 16}
VOICES = {"Maya": "af_heart", "Rowan": "am_michael"}
PRONUNCIATIONS = {
    "IaC": "infrastructure as code", "IaaS": "infrastructure as a service",
    "PaaS": "platform as a service", "SaaS": "software as a service",
    "IPv4": "I P version four", "IPv6": "I P version six", "IPsec": "I P sec",
    "IOS XE": "I O S X E", "NX-OS": "N X O S", "Azure Arc": "Azure Ark",
    "802.1X": "eight oh two dot one X", "VNet": "virtual network",
    "VNets": "virtual networks", "OVS": "O V S", "OIDC": "O I D C",
    "IaC CI": "infrastructure as code C I", "CI/CD": "C I and C D",
    "RTO": "R T O", "RPO": "R P O", "CIDR": "cider",
    "SLO": "S L O", "SLA": "S L A", "SLI": "S L I",
    "NSG": "N S G", "BGP": "B G P", "OSPF": "O S P F",
    "VLAN": "V LAN", "TLS": "T L S", "PKI": "P K I",
    "QoS": "Q O S", "ECMP": "E C M P", "VTEP": "V T E P", "KQL": "K Q L",
}
PRONUNCIATION_PATTERN = re.compile(
    r"(?<!\w)(?:" + "|".join(re.escape(value) for value in
                               sorted(PRONUNCIATIONS, key=len, reverse=True)) + r")(?!\w)"
)
IPV4 = re.compile(r"\b(?:\d{1,3}\.){3}\d{1,3}\b")
DIGITS = ("zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine")
SIGNATURE_VERSION = 4
_engine = None
_product = None


def for_speech(text):
    value = re.sub(r"\[(?:pause|silence)[^\]]*\]", " ", text, flags=re.I)
    value = IPV4.sub(lambda match: " dot ".join(" ".join(DIGITS[int(digit)] for digit in part)
                       for part in match[0].split(".")), value)
    value = re.sub(r"/(\d{1,2})(?=\b)", r" slash \1", value)
    value = PRONUNCIATION_PATTERN.sub(lambda match: PRONUNCIATIONS[match[0]], value)
    value = re.sub(r"\bP(\d{2})(?=\b)", r"p \1", value, flags=re.I)
    value = value.replace("→", " to ").replace("≥", " at least ").replace("≤", " at most ")
    value = value.replace("&", " and ").replace("*", "").replace(chr(96), "")
    return re.sub(r"\s+", " ", value).strip()


def caption_chunks(text, limit=104):
    words = text.split()
    chunks = []
    current = ""
    for word in words:
        proposed = f"{current} {word}" if current else word
        if current and len(proposed) > limit:
            chunks.append(current)
            current = word
        else:
            current = proposed
    if current:
        chunks.append(current)
    return chunks


def initialize(model_path, model_name, work, threads, backend):
    global _engine, _product
    model = Path(model_path)
    _product = (Path(work), backend, model.name, model_name)
    if backend == "mlx":
        from mlx_audio.tts.utils import load_model

        _engine = load_model(str(model))
        return

    import sherpa_onnx

    data = model / "espeak-ng-data"
    lexicons = [str(model / name) for name in ("lexicon-us-en.txt", "lexicon-zh.txt") if (model / name).is_file()]
    if not data.is_dir():
        raise ValueError(f"The pinned model is missing phonemizer data at {data}.")
    kokoro = sherpa_onnx.OfflineTtsKokoroModelConfig(
        model=str(model / model_name), voices=str(model / "voices.bin"),
        tokens=str(model / "tokens.txt"), lexicon=",".join(lexicons),
        data_dir=str(data), lang="en-us",
    )
    config = sherpa_onnx.OfflineTtsConfig(
        model=sherpa_onnx.OfflineTtsModelConfig(kokoro=kokoro, num_threads=threads,
                                              provider="cpu"),
        max_num_sentences=1,
    )
    if not config.validate():
        raise ValueError(f"Invalid engine configuration for {model}.")
    _engine = sherpa_onnx.OfflineTts(config)
    if max(SPEAKER_IDS.values()) >= _engine.num_speakers:
        raise ValueError("This model does not contain both selected presenter voices.")


def make_signal(text, speaker, backend):
    speed = 1.0 if speaker == "Maya" else 1.01
    if backend == "mlx":
        segments = _engine.generate(text, voice=VOICES[speaker], speed=speed, lang_code="a")
        return np.concatenate([np.asarray(clip.audio, dtype=np.float32) for clip in segments])
    audio = _engine.generate(text, sid=SPEAKER_IDS[speaker], speed=speed)
    if int(audio.sample_rate) != _engine.sample_rate:
        raise ValueError(f"Unexpected sample rate for {speaker}.")
    return np.asarray(audio.samples, dtype=np.float32)


def speech_segments(text):
    # Short synthesis segments protect intelligibility and avoid the model's input limit.
    for line in caption_chunks(text, limit=255):
        value = for_speech(line)
        if value and value[-1] not in ".?!,:;":
            value += "."
        if value:
            yield line, value


def render(job, fingerprint):
    work, backend, model, model_name = _product
    directory = work / "speech" / job["slug"]
    directory.mkdir(parents=True, exist_ok=True)
    timing = directory / "timeline.json"
    signature = hashlib.sha256(json.dumps(
        [SIGNATURE_VERSION, backend, model, model_name, VOICES, fingerprint],
        ensure_ascii=False, sort_keys=True
    ).encode()).hexdigest()
    name = f"voice-{signature}.wav"
    if timing.is_file() and (directory / name).is_file():
        if json.loads(timing.read_text()).get("signature") == signature:
            return f"Speech cached for {job['slug']}"

    rate = _engine.sample_rate
    frame = 0
    timeline = []
    recording = directory / f"voice-{os.getpid()}.working.wav"
    with wave.open(str(recording), "wb") as target:
        target.setparams((1, 2, rate, 0, "NONE", "not compressed"))
        for scene in job["scenes"]:
            start = frame
            caption_times = []
            for cue in scene["cues"]:
                speaker = cue["speaker"]
                for original, text in speech_segments(cue["text"]):
                    signal = make_signal(text, speaker, backend)
                    if not signal.size:
                        raise ValueError(f"The voice produced no compatible samples for {job['slug']}.")
                    peak = float(np.max(np.abs(signal)))
                    if peak <= 0.0001:
                        raise ValueError(f"The voice clip is silent for {job['slug']}.")
                    # Level the two hosts without erasing emphasis in individual sentences.
                    rms = float(np.sqrt(np.mean(signal * signal)))
                    gain = min(0.95 / peak, max(0.72, min(1.55, 0.08 / max(rms, 0.001))))
                    sample_count = len(signal)
                    target.writeframesraw((signal * gain * 32767).astype("<i2").tobytes())
                    words = caption_chunks(original)
                    scale = sample_count / sum(len(chunk) for chunk in words)
                    accumulated = 0
                    for chunk in words:
                        timestamp = frame + accumulated * scale
                        accumulated += len(chunk)
                        end = frame + accumulated * scale
                        caption_times.append({"start": timestamp / rate, "end": end / rate,
                                              "speaker": speaker, "text": chunk})
                    frame += sample_count
                silent = round(rate * cue["pause"])
                if silent:
                    target.writeframesraw(bytes(silent * 2))
                    frame += silent
            timeline.append({"start": start / rate, "end": frame / rate,
                             "captions": caption_times})
    recording.replace(directory / name)
    temporary = timing.with_suffix(f".{os.getpid()}.working")
    temporary.write_text(json.dumps({"signature": signature, "fingerprint": fingerprint, "audio": name,
                                     "duration": frame / rate, "scenes": timeline}, ensure_ascii=False) + "\n")
    temporary.replace(timing)
    return f"Rendered {job['slug']} using neural voices ({frame / rate:.1f} seconds)"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--plan", required=True, type=Path)
    parser.add_argument("--work", required=True, type=Path)
    parser.add_argument("--model", required=True, type=Path)
    parser.add_argument("--model-file", default="model.onnx")
    parser.add_argument("--backend", choices=("onnx", "mlx"), default="onnx")
    parser.add_argument("--kind", choices=("episode", "lecture"))
    parser.add_argument("--only", action="append", help="A media slug from the plan. Repeat to select more.")
    parser.add_argument("--skip", action="append", default=[], help="Leave a named media slug untouched.")
    parser.add_argument("--missing", action="store_true", help="Reuse audio that matches the current script.")
    parser.add_argument("--processes", type=int, default=2)
    parser.add_argument("--threads", type=int, default=2)
    args = parser.parse_args()
    plan = json.loads(args.plan.read_text())
    if plan["schema"] != 2:
        parser.error("Regenerate the media plan with scripts/media/plan.mjs.")
    jobs = plan["jobs"]
    fingerprints = plan["fingerprints"]
    jobs = [job for job in jobs if (args.kind is None or job["kind"] == args.kind)
            and (not args.only or job["slug"] in args.only)
            and job["slug"] not in args.skip]
    if not jobs:
        parser.error("No media tasks matched the selection.")
    if args.processes < 1 or args.threads < 1:
        parser.error("Process and thread counts must be positive.")
    if args.missing:
        pending = []
        for job in jobs:
            directory = args.work / "speech" / job["slug"]
            receipt = directory / "timeline.json"
            if receipt.is_file():
                timing = json.loads(receipt.read_text())
                audio = timing.get("audio", "")
                if (timing.get("fingerprint") == fingerprints[job["slug"]]
                        and re.fullmatch(r"voice-[a-f0-9]{64}\.wav", audio)
                        and (directory / audio).is_file()):
                    continue
            pending.append(job)
        print(f"Reusing {len(jobs) - len(pending)} recordings with current scripts; {len(pending)} to render.",
              flush=True)
        jobs = pending
        if not jobs:
            return
    if args.processes == 1 or len(jobs) == 1:
        initialize(args.model, args.model_file, args.work, args.threads, args.backend)
        for job in jobs:
            print(render(job, fingerprints[job["slug"]]), flush=True)
        return
    with ProcessPoolExecutor(max_workers=min(args.processes, len(jobs)), initializer=initialize,
                             initargs=(args.model, args.model_file, args.work, args.threads, args.backend)) as pool:
        tasks = {pool.submit(render, job, fingerprints[job["slug"]]): job["slug"] for job in jobs}
        failures = []
        for task in as_completed(tasks):
            try:
                print(task.result(), flush=True)
            except Exception as error:
                failures.append(tasks[task])
                print(f"Failed {tasks[task]}: {error}", flush=True)
        if failures:
            raise SystemExit("Speech generation failed for: " + ", ".join(failures))


if __name__ == "__main__":
    main()
