// Port of [filename]/page.js. The dynamic route segment becomes a query
// string param (see upload.js), read here via URLSearchParams instead of
// useParams(). The three React states (isTranscribing / error / loaded)
// become three sections toggled with the `hidden` attribute instead of
// conditional JSX returns.

import { renderTranscriptionEditor } from './transcript-editor.js';
import { initResultVideo } from './result-video.js';

const stateLoading = document.getElementById('state-loading');
const stateError = document.getElementById('state-error');
const stateContent = document.getElementById('state-content');
const errorMessageEl = document.getElementById('error-message');
const retryBtn = document.getElementById('retry-btn');
const segmentCountEl = document.getElementById('segment-count');
const editorPanel = document.getElementById('editor-panel');
const editorRowsEl = document.getElementById('editor-rows');
const emptyPanel = document.getElementById('empty-panel');
const resultVideoContainer = document.getElementById('result-video');

const filename = new URLSearchParams(window.location.search).get('filename');

let segments = [];
let videoUrl = null;

function showState(state) {
  stateLoading.hidden = state !== 'loading';
  stateError.hidden = state !== 'error';
  stateContent.hidden = state !== 'content';
}

async function loadTranscription() {
  showState('loading');

  try {
    const response = await fetch('/api/transcribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filename }),
    });
    const data = await response.json();

    if (!data.success) {
      throw new Error(data.error || 'Transcription failed.');
    }

    segments = data.segments || [];
    renderContent();
    showState('content');
  } catch (err) {
    errorMessageEl.textContent = err.message || 'Transcription failed.';
    showState('error');
  }
}

function renderContent() {
  initResultVideo(resultVideoContainer, videoUrl, segments);

  if (segments.length === 0) {
    editorPanel.hidden = true;
    emptyPanel.hidden = false;
    segmentCountEl.hidden = true;
  } else {
    editorPanel.hidden = false;
    emptyPanel.hidden = true;
    segmentCountEl.hidden = false;
    segmentCountEl.textContent = `${segments.length} segments`;
    renderTranscriptionEditor(editorRowsEl, segments);
  }
}

async function init() {
  if (!filename) {
    errorMessageEl.textContent = 'No filename was provided.';
    showState('error');
    return;
  }

  showState('loading');

  try {
    // The browser needs the Supabase project URL to build the video's
    // public URL directly (see backend/routes/config.py for why this is a
    // fetch instead of a build-time env var). Wrapped in the same
    // try/catch as the transcribe call below so a network failure here
    // lands on the same error+retry state instead of hanging silently.
    const configResponse = await fetch('/api/config');
    const config = await configResponse.json();
    videoUrl = `${config.supabaseUrl}/storage/v1/object/public/videos/${encodeURIComponent(filename)}`;
  } catch (err) {
    errorMessageEl.textContent = 'Could not load app configuration.';
    showState('error');
    return;
  }

  loadTranscription();
}

// Retry re-runs the whole init sequence (not just the transcribe call) so
// a config-fetch failure gets retried too, not just a transcription one.
retryBtn.addEventListener('click', init);

init();
