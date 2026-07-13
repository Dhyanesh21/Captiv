// Port of TranscriptionEditor.js + TranscriptionItem.js.
//
// State management: `segments` is the single source of truth, owned by
// result-page.js and passed in by reference. There's no virtual DOM here,
// so instead of re-rendering on every keystroke (like the React version's
// setSegments call), each input's own 'input' listener mutates its segment
// object directly. Nothing here ever changes the number of rows (no
// split/merge), so a one-time render on load is enough — no re-render step
// is needed at all after that.

function formatTime(value) {
  const num = Number(value);
  return Number.isFinite(num) ? num.toFixed(2) : value;
}

export function renderTranscriptionEditor(container, segments) {
  container.innerHTML = '';

  segments.forEach((segment) => {
    const row = document.createElement('div');
    row.className = 'editor-row';
    row.append(
      createTimecodeInput(segment, 'start'),
      createTimecodeInput(segment, 'end'),
      createTextInput(segment)
    );
    container.append(row);
  });
}

function createTimecodeInput(segment, key) {
  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'timecode-input';
  input.value = formatTime(segment[key]);

  // Mirrors the React version's startFocused/endFocused state: show the
  // raw stored value while focused (so it's editable precisely), and the
  // 2-decimal formatted value otherwise.
  input.addEventListener('focus', () => {
    input.value = segment[key];
  });
  input.addEventListener('blur', () => {
    input.value = formatTime(segment[key]);
  });
  input.addEventListener('input', (event) => {
    segment[key] = event.target.value;
  });

  return input;
}

function createTextInput(segment) {
  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'text-input';
  input.value = segment.text;
  input.addEventListener('input', (event) => {
    segment.text = event.target.value;
  });
  return input;
}
