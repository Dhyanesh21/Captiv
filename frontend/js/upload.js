const overlay = document.getElementById('upload-overlay');
const input = document.getElementById('upload-input');
const errorEl = document.getElementById('upload-error');

input.addEventListener('change', handleUpload);

async function handleUpload(event) {
  const files = event.target.files;
  if (!files || files.length === 0) return;

  const file = files[0];
  hideError();
  showOverlay();

  try {
    const formData = new FormData();
    formData.append('file', file);

    const response = await fetch('/api/upload', {
      method: 'POST',
      body: formData,
    });
    const data = await response.json();

    if (!data.success || !data.newName) {
      throw new Error(data.error || 'Upload failed.');
    }

    // Full navigation (not a fetch) — matches the original's router.push
    // to a new page, since there's no client-side router here.
    window.location.href = '/result.html?filename=' + encodeURIComponent(data.newName);
  } catch (err) {
    showError(err.message || 'Upload failed.');
    hideOverlay();
  } finally {
    // Reset the input so selecting the same file again re-triggers 'change'.
    event.target.value = '';
  }
}

function showOverlay() {
  overlay.hidden = false;
}

function hideOverlay() {
  overlay.hidden = true;
}

function showError(message) {
  errorEl.textContent = message;
  errorEl.hidden = false;
}

function hideError() {
  errorEl.hidden = true;
  errorEl.textContent = '';
}
