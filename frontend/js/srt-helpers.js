// Direct port of _reference/src/lib/srtHelpers.js. Pure string formatting,
// no framework dependency — this runs in the browser both times it's used:
// building the .srt/.vtt download in Step 7, and as FFmpeg's subtitle
// input file for the burned-in export.

function pad(num, size) {
  return String(num).padStart(size, '0');
}

// Converts seconds (e.g. 12.847) into a timecode string.
// SRT uses a comma before milliseconds (HH:MM:SS,mmm),
// WebVTT uses a dot (HH:MM:SS.mmm).
function formatTime(seconds, msSeparator) {
  const totalMs = Math.round(Number(seconds) * 1000);
  const hours = Math.floor(totalMs / 3600000);
  const minutes = Math.floor((totalMs % 3600000) / 60000);
  const secs = Math.floor((totalMs % 60000) / 1000);
  const ms = totalMs % 1000;
  return `${pad(hours, 2)}:${pad(minutes, 2)}:${pad(secs, 2)}${msSeparator}${pad(ms, 3)}`;
}

// Converts a segments array into a full .srt file string
export function segmentsToSrt(segments) {
  return segments
    .map((seg, i) => {
      const index = i + 1;
      const timing = `${formatTime(seg.start, ',')} --> ${formatTime(seg.end, ',')}`;
      return `${index}\n${timing}\n${seg.text.trim()}\n\n`;
    })
    .join('');
}

// Converts a segments array into a full WebVTT (.vtt) file string
export function segmentsToVtt(segments) {
  const cues = segments
    .map((seg, i) => {
      const index = i + 1;
      const timing = `${formatTime(seg.start, '.')} --> ${formatTime(seg.end, '.')}`;
      return `${index}\n${timing}\n${seg.text.trim()}\n`;
    })
    .join('\n');
  return `WEBVTT\n\n${cues}`;
}
