const segmenter = new Intl.Segmenter('en', { granularity: 'sentence' });
const normal = (text) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

function captionPosition(captions, phrase) {
  const target = normal(phrase);
  let words = '';
  const startOffsets = [];
  for (const caption of captions) {
    startOffsets.push(words.length);
    words += normal(caption.text) + ' ';
  }
  const offset = words.indexOf(target);
  if (offset < 0) return null;
  let i = startOffsets.length - 1;
  while (i > 0 && startOffsets[i] > offset) i--;
  const caption = captions[i];
  const relative = (offset - startOffsets[i]) / Math.max(1, normal(caption.text).length);
  return caption.start + relative * (caption.end - caption.start);
}

function spokenSentences(scene, audio) {
  const source = audio.captions.map(({ text }) => text).join(' ');
  const sentences = [...segmenter.segment(source)].map(({ segment }) => segment.trim()).filter(Boolean);
  return sentences.flatMap((text, index) => {
    const start = index === 0 ? audio.start : captionPosition(audio.captions, text);
    return start === null ? [] : [{ start, text }];
  });
}

function visualBeats(scene, audio) {
  if (scene.type === 'choice') {
    return scene.cues.map(({ text }, index) => ({
      start: index === 0 ? audio.start : captionPosition(audio.captions, text),
      text, choice: index - 1,
    })).filter(({ start }) => start !== null);
  }
  if (scene.type === 'prompt') return scene.items.map((text, index) => ({
    start: index === 0 ? audio.start : captionPosition(audio.captions, text),
    text, prompt: index,
  })).filter(({ start }) => start !== null);
  if (scene.type === 'recap') return [{
    start: audio.start, text: scene.items[1] ?? scene.items[0],
  }];
  const units = spokenSentences(scene, audio);
  if (!units.length) return [{ start: audio.start, text: scene.cues[0].text }];
  const beats = [{ ...units[0] }];
  for (const unit of units.slice(1)) {
    const tail = beats.at(-1);
    if (unit.start - tail.start < 3.25 || audio.end - unit.start < 2.0) {
      tail.text += ' ' + unit.text;
    } else {
      beats.push({ ...unit });
    }
  }
  return beats;
}

export function sceneFrames(scene, audio, storyboard = []) {
  if (storyboard.length) {
    return storyboard.map((frame, index) => {
      const start = index === 0 ? audio.start : captionPosition(audio.captions, frame.cue);
      if (start === null || start >= audio.end) {
        throw new Error(`Storyboard cue missing from narration: ${frame.cue}`);
      }
      return { start, storyboard: frame };
    });
  }
  return visualBeats(scene, audio);
}
