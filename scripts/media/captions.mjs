function formatTime(seconds) {
  const milliseconds = Math.round(seconds * 1000);
  const total = Math.floor(milliseconds / 1000);
  const format = (value, digits = 2) => String(value).padStart(digits, '0');
  return `${format(Math.floor(total / 3600))}:${format(Math.floor(total / 60) % 60)}:${format(total % 60)}.${format(milliseconds % 1000, 3)}`;
}

function escapeCue(value) {
  return value.replace(/[<>&]/g, (char) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' })[char]);
}

function wrapCue(text) {
  const pieces = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    const joined = line ? line + ' ' + word : word;
    if (joined.length <= 48) line = joined;
    else {
      if (line) pieces.push(line);
      line = word;
    }
  }
  if (line) pieces.push(line);
  const tail = pieces.length - 1;
  if (tail < 1) return pieces;
  while (pieces[tail].length < 18) {
    const prior = pieces[tail - 1];
    const boundary = prior.lastIndexOf(' ');
    if (boundary < 17 || prior.length - boundary + pieces[tail].length > 48) break;
    pieces[tail] = prior.slice(boundary + 1) + ' ' + pieces[tail];
    pieces[tail - 1] = prior.slice(0, boundary);
  }
  return pieces;
}

export function lectureCaptions(scenes) {
  let previousSpeaker;
  const vtt = scenes.flatMap(({ captions }) => captions).flatMap(({ start, end, speaker, text }) => {
    const lines = wrapCue(previousSpeaker === speaker ? text : `${speaker}: ${text}`);
    previousSpeaker = speaker;
    const total = lines.reduce((sum, line) => sum + line.length, 0);
    let cursor = start;
    return lines.map((line, index) => {
      const finish = index === lines.length - 1 ? end : cursor + (end - start) * line.length / total;
      // Short single-line cues fit beneath the teaching panels at inline player sizes.
      const cue = `${formatTime(cursor)} --> ${formatTime(finish)} line:88%\n<v ${speaker}>${escapeCue(line)}</v>`;
      cursor = finish;
      return cue;
    });
  });
  return 'WEBVTT\n\n' + vtt.join('\n\n') + '\n';
}
