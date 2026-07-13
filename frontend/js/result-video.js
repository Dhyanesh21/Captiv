// Port of ResultVideo.js: playback + live caption preview (from Step 5),
// plus color/font-size controls, the FFmpeg burned-in export, and the
// .srt/.vtt export buttons.
//
// @ffmpeg/ffmpeg and @ffmpeg/util are vendored locally under ./vendor/
// (raw files copied from their published ESM builds) instead of an npm
// install + bundler step — this is the direct equivalent of the
// original's `import { FFmpeg } from '@ffmpeg/ffmpeg'`.
//
// They're vendored rather than imported straight from a CDN URL because
// @ffmpeg/ffmpeg internally does `new Worker(new URL('./worker.js', import.meta.url))`
// — browsers refuse to construct a Worker from a cross-origin script, and
// blob-ifying just the worker script (the usual CDN workaround) doesn't
// work here because worker.js has its own relative imports (./const.js,
// ./errors.js) that can't resolve from inside a blob: URL. Serving the
// whole package from our own origin sidesteps the problem entirely — same
// origin, plain relative imports, no blob tricks needed.
import { FFmpeg } from './vendor/ffmpeg/index.js';
import { toBlobURL, fetchFile } from './vendor/ffmpeg-util/index.js';
import { segmentsToSrt, segmentsToVtt } from './srt-helpers.js';

const sparklesIconSvg = `
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
    <path stroke-linecap="round" stroke-linejoin="round" d="M9.813 15.904 9 18.75l-.813-2.846a4.5 4.5 0 0 0-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 0 0 3.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 0 0 3.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 0 0-3.09 3.09ZM18.259 8.715 18 9.75l-.259-1.035a3.375 3.375 0 0 0-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 0 0 2.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 0 0 2.456 2.456L21.75 6l-1.035.259a3.375 3.375 0 0 0-2.456 2.456ZM16.894 20.567 16.5 21.75l-.394-1.183a2.25 2.25 0 0 0-1.423-1.423L13.5 18.75l1.183-.394a2.25 2.25 0 0 0 1.423-1.423l.394-1.183.394 1.183a2.25 2.25 0 0 0 1.423 1.423l1.183.394-1.183.394a2.25 2.25 0 0 0-1.423 1.423Z" />
  </svg>
`;

// One FFmpeg instance for the whole page, loaded lazily on first use —
// same as the original's `ffmpegRef.current` cache.
let ffmpegInstance = null;

async function getFFmpeg() {
  if (ffmpegInstance) return ffmpegInstance;

  const ffmpeg = new FFmpeg();
  // The ESM build, not UMD: worker.js runs inside a module worker (see
  // vendor/ffmpeg/classes.js), and a module worker can't call
  // importScripts(), so worker.js loads the core via `import(coreURL)`
  // instead — which needs a real `export default`. The UMD build (what the
  // original Next.js app pointed at) doesn't have one, so it silently fails
  // to import inside the worker with no error surfacing to the page.
  const coreBaseURL = 'https://unpkg.com/@ffmpeg/core@0.12.2/dist/esm';
  await ffmpeg.load({
    coreURL: await toBlobURL(`${coreBaseURL}/ffmpeg-core.js`, 'text/javascript'),
    wasmURL: await toBlobURL(`${coreBaseURL}/ffmpeg-core.wasm`, 'application/wasm'),
  });
  ffmpegInstance = ffmpeg;
  return ffmpeg;
}

// ASS color format is &HBBGGRR& — reversed byte order from CSS hex (#RRGGBB)
function toFFmpegColor(hex) {
  const bgr = hex.slice(5, 7) + hex.slice(3, 5) + hex.slice(1, 3);
  return '&H' + bgr + '&';
}

// Maps the font <select> value to the vendored .ttf file and the font's
// actual internal family name (checked via fontTools' name table for each
// file — libass's Fontname= has to match that, not the filename).
const FONT_OPTIONS = {
  roboto: { file: 'Roboto-Bold.ttf', familyName: 'Roboto' },
  anton: { file: 'Anton-Regular.ttf', familyName: 'Anton' },
  bebasneue: { file: 'BebasNeue-Regular.ttf', familyName: 'Bebas Neue' },
  poppins: { file: 'Poppins-Bold.ttf', familyName: 'Poppins' },
  lato: { file: 'Lato-Bold.ttf', familyName: 'Lato' },
};

export function initResultVideo(container, src, segments) {
  container.innerHTML = `
    <div class="video-stage">
      <div class="render-overlay" hidden>
        <div class="render-overlay-inner">
          <p class="render-overlay-label">Burning in your captions&hellip;</p>
          <div class="progress-track"><div class="progress-fill"></div></div>
          <span class="progress-label">0%</span>
        </div>
      </div>
      <video class="video-el" controls></video>
      <div class="caption-overlay" hidden><span></span></div>
    </div>
    <div class="video-controls">
      <div class="video-controls-row">
        <label class="control-label">Text
          <input type="color" class="color-input" data-role="primary-color" value="#ffffff" />
        </label>
        <label class="control-label">
          <input type="checkbox" data-role="outline-enabled" checked />
          Outline
          <input type="color" class="color-input" data-role="outline-color" value="#000000" />
        </label>
        <label class="control-label">Font size
          <input type="number" min="12" max="80" class="number-input" data-role="font-size" value="30" />
        </label>
        <label class="control-label">Font
          <select class="select-input" data-role="font-select">
            <option value="roboto" selected>Roboto</option>
            <option value="anton">Anton</option>
            <option value="bebasneue">Bebas Neue</option>
            <option value="poppins">Poppins</option>
            <option value="lato">Lato</option>
          </select>
        </label>
      </div>
      <div class="video-actions-row">
        <button type="button" class="btn btn-primary" data-role="apply-btn">
          ${sparklesIconSvg}
          <span data-role="apply-btn-label">Apply captions</span>
        </button>
        <a class="chip" data-role="download-video-link" download="captioned-video.mp4" hidden>Download video</a>
        <div class="video-actions-secondary">
          <button type="button" class="chip" data-role="export-srt">Export .srt</button>
          <button type="button" class="chip" data-role="export-vtt">Export .vtt</button>
        </div>
      </div>
      <div class="render-error" data-role="render-error" hidden></div>
    </div>
  `;

  const video = container.querySelector('.video-el');
  const captionOverlay = container.querySelector('.caption-overlay');
  const captionText = captionOverlay.querySelector('span');
  const renderOverlay = container.querySelector('.render-overlay');
  const progressFill = container.querySelector('.progress-fill');
  const progressLabel = container.querySelector('.progress-label');
  const primaryColorInput = container.querySelector('[data-role="primary-color"]');
  const outlineColorInput = container.querySelector('[data-role="outline-color"]');
  const outlineEnabledInput = container.querySelector('[data-role="outline-enabled"]');
  const fontSizeInput = container.querySelector('[data-role="font-size"]');
  const fontSelect = container.querySelector('[data-role="font-select"]');
  const applyBtn = container.querySelector('[data-role="apply-btn"]');
  const applyBtnLabel = container.querySelector('[data-role="apply-btn-label"]');
  const downloadVideoLink = container.querySelector('[data-role="download-video-link"]');
  const exportSrtBtn = container.querySelector('[data-role="export-srt"]');
  const exportVttBtn = container.querySelector('[data-role="export-vtt"]');
  const renderErrorEl = container.querySelector('[data-role="render-error"]');

  video.src = src;

  // Once a captioned version has been rendered, this stays truthy for
  // good — captions are baked into the frames, so the live overlay never
  // needs to come back on for this page load.
  let renderedUrl = null;

  const hasSegments = segments.length > 0;
  applyBtn.disabled = !hasSegments;
  exportSrtBtn.disabled = !hasSegments;
  exportVttBtn.disabled = !hasSegments;

  function setProgress(fraction) {
    const pct = Math.round(Math.min(Math.max(fraction, 0), 1) * 100);
    progressFill.style.width = `${pct}%`;
    progressLabel.textContent = `${pct}%`;
  }

  // The outline color swatch is irrelevant once outline is off, so grey it
  // out to match — same idea as the disabled Apply/Export buttons above.
  function updateOutlineColorState() {
    outlineColorInput.disabled = !outlineEnabledInput.checked;
  }
  outlineEnabledInput.addEventListener('change', updateOutlineColorState);
  updateOutlineColorState();

  // Live caption preview — same mechanism as Step 5.
  video.addEventListener('timeupdate', () => {
    if (renderedUrl) return;

    const t = video.currentTime;
    const current = segments.find(
      (seg) => t >= Number(seg.start) && t <= Number(seg.end)
    );

    if (current && current.text.trim()) {
      captionText.textContent = current.text.trim();
      captionOverlay.hidden = false;
    } else {
      captionOverlay.hidden = true;
    }
  });

  // Triggers a browser download for a generated subtitle file.
  function downloadSubtitles(format) {
    const content = format === 'vtt' ? segmentsToVtt(segments) : segmentsToSrt(segments);
    const mime = format === 'vtt' ? 'text/vtt' : 'application/x-subrip';
    const url = URL.createObjectURL(new Blob([content], { type: mime }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `captions.${format}`;
    link.click();
    URL.revokeObjectURL(url);
  }

  exportSrtBtn.addEventListener('click', () => downloadSubtitles('srt'));
  exportVttBtn.addEventListener('click', () => downloadSubtitles('vtt'));

  applyBtn.addEventListener('click', async () => {
    applyBtn.disabled = true;
    applyBtnLabel.textContent = 'Rendering…';
    renderErrorEl.hidden = true;
    renderOverlay.hidden = false;
    setProgress(0);

    try {
      const ffmpeg = await getFFmpeg();
      const inputName = 'input.mp4';
      const outputName = 'output.mp4';

      ffmpeg.on('log', ({ message }) => {
        const match = /time=([0-9:.]+)/.exec(message);
        if (match && video.duration) {
          const [h, m, s] = match[1].split(':');
          const done = Number(h) * 3600 + Number(m) * 60 + parseFloat(s);
          setProgress(done / video.duration);
        }
      });

      await ffmpeg.writeFile(inputName, await fetchFile(src));
      await ffmpeg.writeFile('subs.srt', segmentsToSrt(segments));
      // Write the selected font into FFmpeg's virtual filesystem so libass
      // can find it via fontsdir=. below.
      const font = FONT_OPTIONS[fontSelect.value];
      const fontResponse = await fetchFile(`/fonts/${font.file}`);
      await ffmpeg.writeFile(font.file, fontResponse);

      // Outline=0 zeroes the border thickness regardless of OutlineColour —
      // the standard ASS way to turn a text outline off entirely, rather
      // than trying to make the outline color "transparent".
      const outlinePart = outlineEnabledInput.checked
        ? `OutlineColour=${toFFmpegColor(outlineColorInput.value)}`
        : 'Outline=0';

      const style =
        `Fontname=${font.familyName},FontSize=${fontSizeInput.value},MarginV=70,` +
        `PrimaryColour=${toFFmpegColor(primaryColorInput.value)},` +
        outlinePart;

      await ffmpeg.exec([
        '-i', inputName,
        '-preset', 'ultrafast',
        '-vf', `subtitles=subs.srt:fontsdir=.:force_style='${style}'`,
        outputName,
      ]);

      const data = await ffmpeg.readFile(outputName);
      renderedUrl = URL.createObjectURL(new Blob([data.buffer], { type: 'video/mp4' }));

      video.src = renderedUrl;
      captionOverlay.hidden = true;
      downloadVideoLink.href = renderedUrl;
      downloadVideoLink.hidden = false;
    } catch (err) {
      console.error('Caption rendering failed:', err);
      renderErrorEl.textContent = 'Rendering failed — see console for details.';
      renderErrorEl.hidden = false;
    } finally {
      renderOverlay.hidden = true;
      setProgress(1);
      applyBtn.disabled = !hasSegments;
      applyBtnLabel.textContent = 'Apply captions';
    }
  });
}
