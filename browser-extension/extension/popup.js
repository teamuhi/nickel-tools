// Shared popup logic: tab switching, job/progress + error rendering, settings
// and theme. The YouTube and Twitter panels live in youtube.js / twitter.js and
// plug in through the `panels` registry below. The Web panel lives in web.js.

const HTTP_URL_RE = /^https?:\/\//i;
const TWEET_URL_RE = /^https?:\/\/(?:[\w-]+\.)?(?:x|twitter)\.com\/(?:[^/?#]+|i\/web)\/status(?:es)?\/\d+/i;
const INSTAGRAM_URL_RE = /^https?:\/\/(?:[\w-]+\.)?instagram\.com\/(?:p|reel|reels|tv)\//i;
const TIKTOK_URL_RE = /^https?:\/\/(?:[\w-]+\.)?tiktok\.com\/(?:@[^/?#]+\/video\/\d+|t\/[\w-]+)/i;

const X_HOST_RE = /^https?:\/\/(?:[\w-]+\.)?(?:x|twitter)\.com\//i;

const ACTION_LOCK_MS = 600;

const $ = (id) => document.getElementById(id);

const downloadBtn = $('download');
const downloadToBtn = $('download-to');
const actionsEl = $('actions');
const progressWrap = $('progress-wrap');
const progressBar = $('progress-bar');
const progressText = $('progress-text');
const jobErrorEl = $('job-error');

let currentTabUrlValue = null;
let currentTabId = null;
let activeTab = 'youtube';
let lastJob = null; // the newest job of the current tab
let queue = []; // running + waiting jobs across all tabs: [{ id, title, source, mode, status, percent, tabUrl }]
let actionsLocked = false; // briefly set after a click, against double-clicks

// name -> { el, accepts(url), hint, loadingText, load(url) -> Promise, payload() -> {...},
//           state: undefined | 'loading' | 'ready' | 'error' | 'unsupported' }
const panels = {};

// ---------------------------------------------------------------- helpers

// Background replies { ok: false, error, errorCode, errorHint, errorDetail }
// on failure (both browsers); turn that into a thrown error carrying the code.
class AppError extends Error {
  constructor(res) {
    super(res.error);
    this.code = res.errorCode;
    this.hint = res.errorHint;
    this.detail = res.errorDetail;
  }
}

function send(message) {
  return browser.runtime.sendMessage(message).then((res) => {
    if (res && res.ok === false) throw new AppError(res);
    return res;
  });
}

// Like send(), for requests that must be answered. An empty reply means the
// background script doesn't know the message (a stale copy still running
// after an update), so say that instead of letting callers crash on undefined.
function request(message) {
  return send(message).then((res) => {
    if (res == null) {
      throw new Error('No reply from the extension background. Reload the extension (or restart the browser) and try again.');
    }
    return res;
  });
}

// Last-used options for a panel (storage.local), unless the user turned
// "Remember my last-used options" off in Settings.
async function loadPrefs(keys) {
  const { rememberOptions } = await browser.storage.local.get('rememberOptions');
  return rememberOptions === false ? {} : browser.storage.local.get(keys);
}

// The tab being downloaded from: the one the popup was opened on, or the one a
// detached window was opened for (?tabId=...).
const detachedTabId = Number(new URLSearchParams(location.search).get('tabId')) || null;

function currentTab() {
  if (detachedTabId) return browser.tabs.get(detachedTabId);
  return browser.tabs.query({ active: true, currentWindow: true }).then((tabs) => tabs[0]);
}

function formatBytes(bytes) {
  if (bytes == null) return null;
  const units = ['B', 'KB', 'MB', 'GB'];
  let n = bytes;
  let i = 0;
  while (n >= 1024 && i < units.length - 1) {
    n /= 1024;
    i++;
  }
  return n.toFixed(i === 0 ? 0 : (n < 10 ? 1 : 0)) + ' ' + units[i];
}

function textNode(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

// 83.5 -> "1:23.5"
function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  return m + ':' + (seconds - m * 60).toFixed(1).padStart(4, '0');
}

// Accepts "12", "12.5", "1:02", "1:02.5"; returns null if unparseable.
function parseTime(text) {
  const m = /^\s*(?:(\d+):)?(\d+(?:\.\d+)?)\s*$/.exec(text);
  return m ? (m[1] ? Number(m[1]) * 60 : 0) + Number(m[2]) : null;
}

// What a Start/End box accepts: an absolute time (see parseTime), or an
// operand that moves the box's current value: "+1000" / "-250" add or subtract
// centiseconds (+1000 = 10 s), "+10s" / "-1.5s" seconds, "+500ms" milliseconds,
// "+1:30" minutes:seconds. Returns seconds, or null if unparseable.
function parseTimeInput(text, current) {
  const m = /^\s*([+-])\s*(.*?)\s*$/.exec(text);
  if (!m) return parseTime(text);
  const body = m[2];
  const unit = /^(\d+(?:\.\d+)?)\s*(ms|s)?$/i.exec(body);
  let delta;
  if (unit) delta = Number(unit[1]) / (unit[2] ? (unit[2].toLowerCase() === 's' ? 1 : 1000) : 100);
  else delta = parseTime(body); // 1:30 / 1:30.5
  return delta == null ? null : current + (m[1] === '-' ? -delta : delta);
}

// The trim timeline (two range thumbs + Start/End boxes) used by the X GIF and
// the YouTube clip. The Start/End boxes take operands too (see parseTimeInput). It owns the { start, end } selection (tenths of a second,
// at least `minLength` apart) and calls onChange(selection, moved) after every
// change, `moved` being 'start' / 'end' when the user dragged or typed one.
function createTrim({ range, start, end, startText, endText, minLength = 0.1, onChange }) {
  let value = { start: 0, end: 0 };

  function draw() {
    const max = Number(end.max) || 1;
    range.style.setProperty('--lo-f', value.start / max);
    range.style.setProperty('--hi-f', value.end / max);
    start.value = value.start;
    end.value = value.end;
    startText.value = formatTime(value.start);
    endText.value = formatTime(value.end);
  }

  // Keeps start < end by at least minLength, moving whichever thumb was not touched last.
  function set(from, to, moved) {
    const max = Number(end.max) || 0;
    from = Math.max(0, Math.min(from, max));
    to = Math.max(0, Math.min(to, max));
    if (to - from < minLength) {
      if (moved === 'start') from = Math.max(0, to - minLength);
      else to = Math.min(max, from + minLength);
    }
    value = { start: Math.round(from * 10) / 10, end: Math.round(to * 10) / 10 };
    draw();
    onChange(value, moved);
  }

  start.addEventListener('input', () => set(Number(start.value), value.end, 'start'));
  end.addEventListener('input', () => set(value.start, Number(end.value), 'end'));
  startText.addEventListener('change', () => {
    const t = parseTimeInput(startText.value, value.start);
    set(t == null ? value.start : t, value.end, 'start');
  });
  endText.addEventListener('change', () => {
    const t = parseTimeInput(endText.value, value.end);
    set(value.start, t == null ? value.end : t, 'end');
  });

  return {
    get: () => value,
    // A new media length: sizes the range and selects start..end (default: all of it).
    reset(duration, { start: from = 0, end: to = duration } = {}) {
      end.max = start.max = duration || 1;
      value = { start: Math.min(from, duration), end: Math.min(to, duration) };
      draw();
      onChange(value);
    },
  };
}

const SOURCE_TILES = { youtube: 'YT', twitter: 'X', web: 'WEB' };

// Constant markup only (never page text), so innerHTML is safe here.
const ICONS = {
  folder: '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round" aria-hidden="true"><path d="M1.5 4.5a1 1 0 0 1 1-1h3.2l1.2 1.5h6.6a1 1 0 0 1 1 1v6.5a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1z"/></svg>',
  page: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4"/></svg>',
  remove: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>',
  pause: '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>',
  play: '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true"><path d="M7 5v14l12-7z"/></svg>',
};

function iconButton(icon, label, onClick, disabled) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'icon-mini';
  btn.title = label;
  btn.setAttribute('aria-label', label);
  btn.innerHTML = ICONS[icon];
  btn.disabled = !!disabled;
  btn.addEventListener('click', onClick);
  return btn;
}

// One row of the queue and history lists: source tile, title, muted meta line
// (and an optional progress bar, 0-100) and icon buttons. Titles come from pages,
// so everything is set via textContent.
function listItem({ source, title, meta, actions = [], progress = null, paused = false }) {
  const item = document.createElement('div');
  item.className = 'list-item' + (paused ? ' is-paused' : '');
  const text = document.createElement('div');
  text.className = 'li-text';
  const titleEl = textNode('div', 'li-title', title);
  titleEl.title = title;
  text.append(titleEl, textNode('div', 'li-meta', meta));
  if (progress != null) {
    const bar = document.createElement('div');
    bar.className = 'li-bar';
    bar.setAttribute('role', 'progressbar');
    bar.setAttribute('aria-valuenow', String(Math.round(progress)));
    const fill = document.createElement('div');
    fill.style.transform = 'scaleX(' + Math.max(0, Math.min(100, progress)) / 100 + ')';
    bar.append(fill);
    text.append(bar);
  }
  const buttons = document.createElement('div');
  buttons.className = 'li-actions';
  buttons.append(...actions);
  item.append(textNode('span', 'src-tile', SOURCE_TILES[source] || SOURCE_TILES.youtube), text, buttons);
  return item;
}

// err: { code, message, hint, detail }. Built with textContent only, since
// message/detail can echo page or server text.
function fillError(el, err) {
  el.replaceChildren();
  if (err.code) el.append(textNode('span', 'err-code', err.code));
  el.append(textNode('div', 'err-msg', err.message));
  if (err.hint) el.append(textNode('div', 'err-hint', err.hint));
  if (err.detail && err.detail !== err.message) {
    const details = document.createElement('details');
    details.append(textNode('summary', '', 'Details'), textNode('pre', '', err.detail));
    el.append(details);
  }
  el.classList.remove('hidden');
}

// loading: show the spinner icon before the text (the panel is fetching media info).
function panelMessage(name, text, loading) {
  const el = panels[name].el;
  const msg = el.querySelector('.msg');
  msg.textContent = text;
  msg.classList.toggle('is-loading', !!loading);
  msg.setAttribute('aria-busy', String(!!loading));
  el.querySelector('.error-box').classList.add('hidden');
}

function panelError(name, err) {
  const el = panels[name].el;
  el.querySelector('.msg').textContent = '';
  fillError(el.querySelector('.error-box'), { code: err.code, message: err.message, hint: err.hint, detail: err.detail });
}

// Shown when the native host answers with an older payload than the popup expects.
function noteOutdatedHost(name, outdated) {
  panels[name].el.querySelector('.host-note').classList.toggle('hidden', !outdated);
}

function noteYtdlp(info) {
  if (!info || !info.version) return;
  const age = info.age_days != null ? ' (' + info.age_days + ' days old)' : '';
  const el = $('ytdlp-info');
  el.textContent = 'yt-dlp ' + info.version + age;
  el.classList.toggle('is-stale', info.age_days != null && info.age_days > 90);
}

// ------------------------------------------------------------------ tabs

// Reflects the selected output in the footer button, the hint under it and the
// filename extension badge. Panels expose output() -> { label, ext, hint }.
function refreshOutput() {
  const panel = panels[activeTab];
  const out = panel && panel.state === 'ready' && panel.output ? panel.output() : null;
  // With downloads ahead, a new one is queued behind them.
  const verb = queue.length ? 'Queue' : 'Download';
  $('download-label').textContent = out ? verb + ' ' + out.label : verb;
  $('action-hint').textContent = queue.length
    ? 'Starts after ' + queue.length + (queue.length === 1 ? ' download' : ' downloads') + ' ahead'
    : (out && out.hint ? out.hint : '');
  if (panel && panel.extEl) panel.extEl.textContent = out ? out.ext : '';
}

// A running job no longer blocks the buttons: another click just queues behind it.
function syncActions() {
  const panel = panels[activeTab];
  const ready = panel.state === 'ready';
  $('download-controls').classList.toggle('hidden', !ready);
  actionsEl.classList.toggle('hidden', !ready && !queue.length); // the Downloads panel needs to stay reachable
  const blocked = actionsLocked || (panel.canDownload && !panel.canDownload());
  downloadBtn.disabled = blocked;
  downloadToBtn.disabled = blocked;
  refreshOutput();
}

function lockActions() {
  actionsLocked = true;
  syncActions();
  setTimeout(() => {
    actionsLocked = false;
    syncActions();
  }, ACTION_LOCK_MS);
}

const WEB_FALLBACK_CODES = ['E_UNSUPPORTED_URL', 'E_NO_MEDIA', 'E_EXTRACTOR_BROKEN', 'E_UNKNOWN'];
const YOUTUBE_HOST_RE = /^https?:\/\/(?:[\w-]+\.)?(?:youtube\.com|youtu\.be)\//i; // keep its yt-dlp error visible

function loadPanel(name) {
  const panel = panels[name];
  if (panel.state) return;
  if (!panel.accepts(currentTabUrlValue)) {
    panel.state = 'unsupported';
    panelMessage(name, typeof panel.hint === 'function' ? panel.hint(currentTabUrlValue) : panel.hint);
    return;
  }
  panel.state = 'loading';
  panelMessage(name, panel.loadingText, true);
  const run = (panel.run = {}); // a pop-out window can switch tabs mid-load: drop the stale result
  panel.load(currentTabUrlValue)
    .then(() => {
      if (panel.run !== run) return;
      panel.state = 'ready';
      panelMessage(name, '');
      syncActions();
    })
    .catch((err) => {
      if (panel.run !== run) return;
      panel.state = 'error';
      panelError(name, err);
      syncActions();
      // yt-dlp can't use this page (no video, or the site blocks/breaks its
      // extractor): the Web tab can still list its images and files.
      if (name === 'youtube' && WEB_FALLBACK_CODES.includes(err.code) && !YOUTUBE_HOST_RE.test(currentTabUrlValue) && activeTab === name && panels.web && panels.web.accepts(currentTabUrlValue)) {
        selectTab('web');
      }
    });
}

function selectTab(name) {
  activeTab = name;
  document.body.dataset.tab = name; // the Twitter and Web tabs get a wider popup
  const sourceLabel = $('source-label');
  const selectedOption = $('source-options').querySelector('[data-tab="' + name + '"]');
  if (sourceLabel) sourceLabel.textContent = selectedOption ? selectedOption.textContent : name;
  document.querySelectorAll('#source-options [data-tab]').forEach((option) => {
    option.setAttribute('aria-selected', String(option.dataset.tab === name));
  });
  for (const key in panels) panels[key].el.classList.toggle('hidden', key !== name);
  loadPanel(name);
  renderJob(lastJob);
}

const sourceTrigger = $('source-trigger');
const sourceMenu = $('source-menu');
const sourceSearch = $('source-search');

function setSourceMenu(open, focusSearch) {
  sourceMenu.classList.toggle('hidden', !open);
  sourceTrigger.setAttribute('aria-expanded', String(open));
  if (open) {
    sourceSearch.value = '';
    document.querySelectorAll('#source-options [data-tab]').forEach((option) => { option.hidden = false; });
    if (focusSearch) setTimeout(() => sourceSearch.focus(), 0);
  }
}

sourceTrigger.addEventListener('click', () => setSourceMenu(sourceMenu.classList.contains('hidden')));
sourceTrigger.addEventListener('dblclick', () => setSourceMenu(true, true));

sourceSearch.addEventListener('input', () => {
  const query = sourceSearch.value.trim().toLowerCase();
  document.querySelectorAll('#source-options [data-tab]').forEach((option) => {
    option.hidden = !option.textContent.toLowerCase().includes(query);
  });
});

sourceSearch.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') setSourceMenu(false);
  if (e.key === 'Enter') {
    const first = $('source-options').querySelector('[data-tab]:not([hidden])');
    if (first) {
      selectTab(first.dataset.tab);
      setSourceMenu(false);
    }
  }
});

$('source-options').addEventListener('click', (e) => {
  const option = e.target.closest('[data-tab]');
  if (!option) return;
  selectTab(option.dataset.tab);
  setSourceMenu(false);
});

document.addEventListener('click', (e) => {
  if (!e.target.closest('.source-picker')) setSourceMenu(false);
});

// -------------------------------------------------------------- job / UI

function renderJob(job) {
  lastJob = job || null;
  const show = !!job && (job.source || 'youtube') === activeTab;
  progressWrap.classList.toggle('hidden', !show);
  syncActions();
  if (!show) return;

  const percent = job.percent || 0;
  progressBar.style.transform = 'scaleX(' + (percent / 100) + ')';
  if (job.pending === 'cancel') {
    progressText.textContent = 'Cancelling…';
  } else if (job.status === 'paused') {
    progressText.textContent = 'Paused · ' + percent + '%';
  } else if (job.status === 'cancelled') {
    progressText.textContent = 'Cancelled';
  } else if (job.status === 'queued') {
    const place = queue.filter((j) => j.status === 'queued').findIndex((j) => j.id === job.id) + 1;
    progressText.textContent = 'Queued' + (place ? ' · #' + place + ' in line' : '…');
  } else if (job.status === 'starting') {
    progressText.textContent = 'Starting…';
  } else if (job.status === 'downloading') {
    progressText.textContent = 'Downloading' + (job.total > 1 ? ' ' + job.item + ' of ' + job.total : '') + '… ' + percent + '%';
  } else if (job.status === 'retrying') {
    progressText.textContent = 'The site blocked a direct download. Retrying in the browser' + (job.total > 1 ? ' ' + job.item + ' of ' + job.total : '') + '…';
  } else if (job.status === 'converting') {
    progressText.textContent = 'Converting' + (job.total > 1 ? ' ' + job.item + ' of ' + job.total : '') + '…' + (job.source === 'twitter' ? ' ' + percent + '%' : '');
  } else if (job.status === 'tagging') {
    progressText.textContent = 'Writing tags…';
  } else if (job.status === 'rendering') {
    progressText.textContent = 'Rendering card… ' + percent + '%';
  } else if (job.status === 'finished') {
    progressText.textContent = 'Saved as ' + job.filename + (job.warning ? '\n' + job.warning : '');
  } else if (job.status === 'error') {
    progressText.textContent = 'Failed';
  }
  progressWrap.classList.toggle('is-success', job.status === 'finished');
  progressWrap.classList.toggle('is-error', job.status === 'error');
  if (job.status === 'error') {
    fillError(jobErrorEl, { code: job.errorCode, message: job.error, hint: job.errorHint, detail: job.errorDetail });
  } else {
    jobErrorEl.classList.add('hidden');
  }
}

const STATUS_LABELS = { starting: 'Starting', downloading: 'Downloading', paused: 'Paused', converting: 'Converting', tagging: 'Writing tags', rendering: 'Rendering card', retrying: 'Retrying in browser' };
const PENDING_LABELS = { pause: 'Pausing…', resume: 'Resuming…', cancel: 'Cancelling…' };
const CANCEL_CONFIRM_MS = 3000;

let cancelArmed = null; // id of the running job whose Cancel button was clicked once (it needs a second click)
let cancelArmTimer = null;

function showQueueNote(text) {
  const note = $('queue-note');
  note.textContent = text || '';
  note.classList.toggle('hidden', !text);
}

// Pause / resume / cancel a running download; the host confirms with the job's next status.
function controlJob(job, action) {
  showQueueNote('');
  return send({ type: 'controlJob', id: job.id, action })
    .then(refreshJobState)
    .catch((err) => {
      showQueueNote(err.message + (err.hint ? ' ' + err.hint : ''));
      return refreshJobState();
    });
}

// Cancelling a running download throws its progress away, so the first click only arms the button.
function cancelClicked(job) {
  clearTimeout(cancelArmTimer);
  if (cancelArmed !== job.id) {
    cancelArmed = job.id;
    cancelArmTimer = setTimeout(() => {
      cancelArmed = null;
      renderQueue();
    }, CANCEL_CONFIRM_MS);
    renderQueue();
    return;
  }
  cancelArmed = null;
  controlJob(job, 'cancel');
}

function queueItem(job, waitingPlace) {
  const waiting = job.status === 'queued';
  const paused = job.status === 'paused';
  const armed = cancelArmed === job.id;
  const percent = Math.round(job.percent || 0);
  let meta;
  let actions;
  if (waiting) {
    meta = 'Waiting · #' + waitingPlace + ' in line';
    actions = [iconButton('remove', 'Remove from queue', () => send({ type: 'removeQueued', id: job.id }).then(refreshJobState).catch(() => {}))];
  } else {
    meta = job.pending ? PENDING_LABELS[job.pending] : armed ? 'Click × again to cancel' : (STATUS_LABELS[job.status] || 'Working') + (job.status === 'starting' ? '' : ' · ' + percent + '%');
    const pauseBtn = paused
      ? iconButton('play', 'Resume download', () => controlJob(job, 'resume'), !!job.pending)
      : iconButton('pause', job.status === 'downloading' ? 'Pause download' : "Can't pause during this step", () => controlJob(job, 'pause'), !!job.pending || job.status !== 'downloading');
    const cancelBtn = iconButton('remove', armed ? 'Click again to cancel this download' : 'Cancel download', () => cancelClicked(job), job.pending === 'cancel');
    cancelBtn.classList.toggle('is-armed', armed);
    actions = [pauseBtn, cancelBtn];
  }
  return listItem({
    source: job.source,
    title: job.title || 'Download',
    meta,
    actions,
    progress: waiting ? null : percent,
    paused,
  });
}

// The Downloads panel in the footer: running (or paused) and waiting jobs with
// their controls. Collapsible; hidden while there is nothing to show, and it
// opens by itself when the first download starts.
let queueWasEmpty = true;

function renderQueue() {
  const waiting = queue.filter((job) => job.status === 'queued').length;
  const paused = queue.filter((job) => job.status === 'paused').length;
  const running = queue.length - waiting - paused;
  $('queue').classList.toggle('hidden', !queue.length);
  if (queue.length && queueWasEmpty) $('queue').open = true;
  queueWasEmpty = !queue.length;
  if (cancelArmed && !queue.some((job) => job.id === cancelArmed)) cancelArmed = null;
  $('queue-summary').textContent = 'Downloads · ' + [running && running + ' running', paused && paused + ' paused', waiting && waiting + ' waiting'].filter(Boolean).join(', ');
  let place = 0;
  $('queue-list').replaceChildren(...queue.map((job) => queueItem(job, job.status === 'queued' ? ++place : 0)));
}

// The background replies { job, queue }; a stale copy still running after an
// update replies with just the job.
const readJobState = (res) => (res && Array.isArray(res.queue) ? res : { job: res || null, queue: [] });

function applyJobState(res, forThisTab = true) {
  const state = readJobState(res);
  queue = state.queue;
  renderQueue();
  if (forThisTab) renderJob(state.job);
  else syncActions();
}

function refreshJobState() {
  return send({ type: 'getJob', tabUrl: currentTabUrlValue }).then((res) => applyJobState(res)).catch(syncActions);
}

browser.runtime.onMessage.addListener((message) => {
  if (message.type === 'jobUpdate') applyJobState(message, message.tabUrl === currentTabUrlValue);
});

function buildPayload(type) {
  const url = currentTabUrlValue;
  return Object.assign({ type, tabUrl: url, url, source: activeTab }, panels[activeTab].payload());
}

// `extra` merges into the request, e.g. { downloadDir } for a one-off folder.
// The background queues the job (or ignores an exact repeat), then we resync.
function startDownload(extra) {
  lockActions();
  send(Object.assign(buildPayload('startDownload'), extra))
    .then(refreshJobState)
    .catch((err) => renderJob({ status: 'error', error: err.message, source: activeTab }));
}

// The folder dialog steals focus, which closes the popup, so the background
// script owns the whole sequence (pick a folder, then queue the job). If the
// popup is still open afterwards it just follows the job's updates.
function startDownloadTo() {
  downloadToBtn.disabled = true;
  send(buildPayload('startDownloadTo'))
    .then(refreshJobState)
    .catch((err) => {
      syncActions();
      renderJob({ status: 'error', error: 'Could not start the download: ' + err.message, source: activeTab });
    });
}

downloadBtn.addEventListener('click', () => startDownload());
downloadToBtn.addEventListener('click', startDownloadTo);

// --------------------------------------------------------------- settings

const settingsToggleBtn = $('settings-toggle');
const settingsPanel = $('settings-panel');
const mainEl = $('main');
const settingsStatusEl = $('settings-status');

// One save location per tab. `key` is the field name in the host's config
// messages; `loaded` is the last value the host reported, so Save is only
// enabled for edited fields and only those are sent (an untouched Twitter
// field that is inheriting the YouTube path must not get pinned to it).
const dirFields = {
  youtube: { input: $('download-dir'), browse: $('browse-dir'), key: 'downloadDir', loaded: '' },
  instagram: { input: $('instagram-dir'), browse: $('browse-instagram-dir'), key: 'instagramDownloadDir', loaded: '' },
  tiktok: { input: $('tiktok-dir'), browse: $('browse-tiktok-dir'), key: 'tiktokDownloadDir', loaded: '' },
  twitter: { input: $('twitter-dir'), browse: $('browse-twitter-dir'), key: 'twitterDownloadDir', loaded: '' },
  web: { input: $('web-dir'), browse: $('browse-web-dir'), key: 'webDownloadDir', loaded: '' },
};

// Toggles and selects in the Settings panel (`data-setting`) save straight to
// storage.local as they change; background.js reads the notification/badge ones.
const SETTING_DEFAULTS = {
  showBadge: true, notifyStart: true, notifyFinish: true, notifyError: true, autoReveal: false,
  rememberOptions: true, useXLogin: true,
  theme: 'system', font: 'system', defaultTab: 'auto',
};
const settingInputs = [...document.querySelectorAll('[data-setting]')];
const containerSeg = $('set-container');
const HISTORY_SHOWN = 5;

function setSettingsStatus(text) {
  settingsStatusEl.textContent = text;
}

function flashSettingsStatus(text) {
  setSettingsStatus(text);
  setTimeout(() => setSettingsStatus(''), 1500);
}

function isDirDirty(field) {
  return field.input.value.trim() !== field.loaded;
}

function applyConfig(res) {
  for (const field of Object.values(dirFields)) {
    field.loaded = res[field.key] || '';
    field.input.value = field.loaded;
  }
}

function renderSettingValues(stored) {
  settingInputs.forEach((input) => {
    const key = input.dataset.setting;
    const value = stored[key] != null ? stored[key] : SETTING_DEFAULTS[key];
    if (input.type === 'checkbox') input.checked = value !== false;
    else input.value = String(value);
  });
  const container = stored.defaultContainer || 'mp4';
  containerSeg.querySelectorAll('[data-container]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.container === container)));
}

const relativeTime = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });
const TIME_UNITS = [['day', 86400], ['hour', 3600], ['minute', 60]];

// "5 minutes ago", "yesterday", "now".
function timeAgo(at) {
  const seconds = Math.round((at - Date.now()) / 1000);
  const [unit, size] = TIME_UNITS.find(([, s]) => Math.abs(seconds) >= s) || ['second', 1];
  return relativeTime.format(unit === 'second' ? 0 : Math.round(seconds / size), unit);
}

let historyEntries = [];
let historyExpanded = false;

function historyItem(entry, index) {
  const ext = /\.([A-Za-z0-9]{1,5})$/.exec(entry.filename || '');
  const actions = [iconButton('folder', 'Show in folder', () => send({ type: 'revealFile', path: entry.path }).catch((err) => flashSettingsStatus('Error: ' + err.message)), !entry.path)];
  // Entries saved by older versions have no page URL.
  if (HTTP_URL_RE.test(entry.url || '')) actions.push(iconButton('page', 'Open the source page', () => browser.tabs.create({ url: entry.url })));
  actions.push(iconButton('remove', 'Remove from history', () => {
    historyEntries.splice(index, 1);
    browser.storage.local.set({ history: historyEntries }).then(() => renderHistory(historyEntries, historyExpanded));
  }));
  return listItem({
    source: entry.source,
    title: entry.title || entry.filename || 'Saved',
    meta: [ext && ext[1].toUpperCase(), entry.at && timeAgo(entry.at)].filter(Boolean).join(' · '),
    actions,
  });
}

function renderHistory(history, showAll = false) {
  historyEntries = history || [];
  historyExpanded = showAll;
  const total = historyEntries.length;
  $('history-title').textContent = 'Recent downloads' + (total ? ' (' + total + ')' : '');
  $('clear-history').disabled = !total;
  const shown = showAll ? historyEntries : historyEntries.slice(0, HISTORY_SHOWN);
  $('history-list').replaceChildren(...(total ? shown.map(historyItem) : [textNode('div', 'list-empty hint', 'No downloads yet')]));
  const more = $('history-more');
  more.classList.toggle('hidden', total <= HISTORY_SHOWN);
  more.textContent = showAll ? 'Show less' : 'Show all (' + total + ')';
}

// ---- System log: every error (with its full detail) and browser-fallback step,
// written by the background script to storage.local `logs`, newest first.
const LOG_SHOWN = 5;
const LOG_LEVELS = ['error', 'warn', 'info'];
let logEntries = [];
let logExpanded = false;
let hostLogPath = '';

// The full text of one entry: what an opened entry shows and what Copy copies.
function logText(entry) {
  return [
    new Date(entry.at).toLocaleString() + '  ' + String(entry.level || 'error').toUpperCase() + (entry.code ? '  ' + entry.code : ''),
    entry.message,
    entry.hint && 'Hint: ' + entry.hint,
    entry.source && 'Tab: ' + entry.source,
    entry.context && 'From: ' + entry.context,
    entry.title && 'Title: ' + entry.title,
    entry.url && 'URL: ' + entry.url,
    entry.detail && entry.detail !== entry.message && 'Detail:\n' + entry.detail,
  ].filter(Boolean).join('\n');
}

function logItem(entry) {
  const level = LOG_LEVELS.includes(entry.level) ? entry.level : 'error';
  const item = document.createElement('details');
  item.className = 'log-entry is-' + level;
  const summary = document.createElement('summary');
  summary.append(
    textNode('span', 'log-level', level),
    textNode('span', 'log-msg', (entry.code ? entry.code + ' · ' : '') + entry.message),
    textNode('span', 'log-time', entry.at ? timeAgo(entry.at) : ''),
  );
  item.append(summary, textNode('pre', '', logText(entry)));
  return item;
}

function renderLogs(logs, showAll = logExpanded) {
  logEntries = logs || [];
  logExpanded = showAll;
  const total = logEntries.length;
  const errorCount = logEntries.filter((e) => (e.level || 'error') === 'error').length;
  $('log-title').textContent = 'System log' + (total ? ' (' + total + (errorCount ? ', ' + errorCount + ' errors' : '') + ')' : '');
  $('copy-log').disabled = !total;
  $('clear-log').disabled = !total;
  const shown = showAll ? logEntries : logEntries.slice(0, LOG_SHOWN);
  $('log-list').replaceChildren(...(total ? shown.map(logItem) : [textNode('div', 'list-empty hint', 'No errors logged')]));
  const more = $('log-more');
  more.classList.toggle('hidden', total <= LOG_SHOWN);
  more.textContent = showAll ? 'Show less' : 'Show all (' + total + ')';
}

function loadSettings() {
  setSettingsStatus('Loading…');
  request({ type: 'getConfig' })
    .then((res) => {
      applyConfig(res);
      hostLogPath = res.hostLog || '';
      $('host-log').disabled = !hostLogPath;
      $('about-info').textContent = 'nickel.tools ' + browser.runtime.getManifest().version + ' · '
        + (res.hostVersion ? 'host ' + res.hostVersion : 'host outdated (reinstall nickel.tools to update it)');
      noteYtdlp(res.ytdlp);
      setSettingsStatus('');
    })
    .catch((err) => {
      setSettingsStatus('Error: ' + err.message);
    });
  browser.storage.local.get([...Object.keys(SETTING_DEFAULTS), 'defaultContainer', 'history', 'logs']).then((stored) => {
    renderSettingValues(stored);
    renderHistory(stored.history);
    renderLogs(stored.logs);
  });
}

// New entries show up live while Settings is open.
browser.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.logs && !settingsPanel.classList.contains('hidden')) renderLogs(changes.logs.newValue);
});

// The popup's own script errors go to the system log too.
const logPopupError = (message, detail) => send({ type: 'log', message, detail }).catch(() => {});
window.addEventListener('error', (e) => logPopupError(e.message, e.error && e.error.stack));
window.addEventListener('unhandledrejection', (e) => logPopupError((e.reason && e.reason.message) || String(e.reason), e.reason && e.reason.stack));

// A typed path saves when the field loses focus or Enter is pressed; only that
// field is sent, so an untouched one inheriting the YouTube path isn't pinned.
function saveDir(field) {
  if (!isDirDirty(field)) return;
  setSettingsStatus('Saving…');
  request({ type: 'setConfig', config: { [field.key]: field.input.value.trim() } })
    .then((res) => {
      applyConfig(res);
      flashSettingsStatus('Saved');
    })
    .catch((err) => {
      setSettingsStatus('Error: ' + err.message);
    });
}

Object.values(dirFields).forEach((field) => field.input.addEventListener('change', () => saveDir(field)));

settingInputs.forEach((input) => {
  input.addEventListener('change', () => {
    const key = input.dataset.setting;
    let value = input.type === 'checkbox' ? input.checked : input.value;
    browser.storage.local.set({ [key]: value });
    if (key === 'theme') applyThemePref(value);
    if (key === 'font') applyFontPref(value);
  });
});

containerSeg.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-container]');
  if (!btn) return;
  browser.storage.local.set({ defaultContainer: btn.dataset.container });
  containerSeg.querySelectorAll('[data-container]').forEach((b) => b.setAttribute('aria-selected', String(b === btn)));
});

// Matches --duration-base in popup.css. The settings panel and the main UI
// are tall enough together to push the popup past the browser's max popup
// height, so they're shown one at a time; sequencing the fade avoids both
// being laid out at once.
const PANEL_FADE_MS = 150;

settingsToggleBtn.addEventListener('click', () => {
  const opening = settingsPanel.classList.contains('hidden');
  $('app').classList.toggle('settings-open', opening);
  settingsToggleBtn.setAttribute('aria-pressed', String(opening));
  settingsToggleBtn.title = opening ? 'Close settings' : 'Settings';
  if (opening) {
    loadSettings();
    mainEl.classList.add('hidden');
    setTimeout(() => settingsPanel.classList.remove('hidden'), PANEL_FADE_MS);
  } else {
    settingsPanel.classList.add('hidden');
    setTimeout(() => mainEl.classList.remove('hidden'), PANEL_FADE_MS);
  }
});

// The background script picks the folder and saves it (the popup may close
// while the dialog is open); if we are still here, show the stored result.
Object.entries(dirFields).forEach(([name, field]) => {
  field.browse.addEventListener('click', () => {
    field.browse.disabled = true;
    setSettingsStatus('Choose a folder…');
    request({ type: 'pickDir', source: name })
      .then((res) => {
        field.browse.disabled = false;
        if (res && res.cancelled) {
          setSettingsStatus(''); // user cancelled the dialog
          return;
        }
        applyConfig(res);
        flashSettingsStatus('Saved');
      })
      .catch((err) => {
        field.browse.disabled = false;
        setSettingsStatus('Error: ' + err.message);
      });
  });
});

document.querySelectorAll('[data-open]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const field = dirFields[btn.dataset.open];
    // An empty field is an inherited location; the host resolves it to the
    // folder that downloads for this tab actually land in.
    request({ type: 'openPath', source: btn.dataset.open, path: field.input.value.trim() })
      .then(() => flashSettingsStatus('Opened folder'))
      .catch((err) => setSettingsStatus('Error: ' + err.message));
  });
});

$('clear-history').addEventListener('click', () => {
  browser.storage.local.remove('history').then(() => renderHistory([]));
});

$('history-more').addEventListener('click', () => renderHistory(historyEntries, !historyExpanded));

$('log-more').addEventListener('click', () => renderLogs(logEntries, !logExpanded));

$('clear-log').addEventListener('click', () => {
  browser.storage.local.remove('logs').then(() => renderLogs([]));
});

$('copy-log').addEventListener('click', () => {
  const text = 'nickel.tools ' + browser.runtime.getManifest().version + ' · ' + navigator.userAgent + '\n\n'
    + logEntries.map(logText).join('\n\n----\n\n');
  navigator.clipboard.writeText(text)
    .then(() => flashSettingsStatus('Log copied'))
    .catch((err) => setSettingsStatus('Error: ' + err.message));
});

$('host-log').addEventListener('click', () => {
  send({ type: 'revealFile', path: hostLogPath })
    .then(() => flashSettingsStatus('Opened host log folder'))
    .catch((err) => setSettingsStatus('Error: ' + err.message));
});

// Expand all / Collapse all for the settings dropdowns; the label follows the sections' state.
const foldAllBtn = $('fold-all');
const folds = [...settingsPanel.querySelectorAll('details.fold')];

function syncFoldAll() {
  foldAllBtn.textContent = folds.every((d) => d.open) ? 'Collapse all' : 'Expand all';
}

foldAllBtn.addEventListener('click', () => {
  const open = !folds.every((d) => d.open);
  folds.forEach((d) => { d.open = open; });
  syncFoldAll();
});
folds.forEach((d) => d.addEventListener('toggle', syncFoldAll));

// Two clicks, so a stray one can't wipe the settings.
const resetBtn = $('reset-settings');
let resetTimer = null;
resetBtn.addEventListener('click', () => {
  if (resetTimer === null) {
    resetBtn.textContent = 'Click again to reset';
    resetTimer = setTimeout(() => {
      resetBtn.textContent = 'Reset';
      resetTimer = null;
    }, 4000);
    return;
  }
  clearTimeout(resetTimer);
  resetTimer = null;
  resetBtn.textContent = 'Reset';
  browser.storage.local.clear()
    .then(() => send({ type: 'setConfig', config: { downloadDir: '', twitterDownloadDir: '', webDownloadDir: '' } }))
    .then(() => {
      applyThemePref('system');
      applyFontPref('system');
      loadSettings();
      flashSettingsStatus('Settings reset');
    })
    .catch((err) => setSettingsStatus('Error: ' + err.message));
});

// -------------------------------------------------------------- pop-out

const popoutBtn = $('popout-btn');
if (detachedTabId) document.body.classList.add('is-detached');
if (!browser.windows) popoutBtn.classList.add('hidden'); // e.g. Firefox Android

// A popup closes the moment it loses focus; a window of its own does not.
popoutBtn.addEventListener('click', () => {
  browser.windows.create({ url: 'popup.html?tabId=' + currentTabId, type: 'popup', width: 520, height: 700 })
    .then(() => window.close());
});

// Pop-out window only. Follow: switch to whichever tab the user is viewing (needs the optional
// all-sites permission, asked for on click). Pin: keep the window above all others (native host, Windows).
const followBtn = $('follow-btn');
const pinBtn = $('pin-btn');
const ALL_URLS = { origins: ['<all_urls>'] };
const STALE_CONTENT = ['video-info', 'instagram-content', 'tiktok-content', 'tw-content', 'web-content']; // panel bodies still showing the previous tab
const EXTENSION_URL = browser.runtime.getURL('');
let following = false;
let followTimer = null;

function followTab(tab, force) {
  if (!tab || !tab.url || tab.url.startsWith(EXTENSION_URL)) return;
  if (!force && tab.id === currentTabId && tab.url === currentTabUrlValue) return;
  currentTabId = tab.id;
  currentTabUrlValue = tab.url;
  document.querySelectorAll('video').forEach((video) => video.pause());
  STALE_CONTENT.forEach((id) => $(id).classList.add('hidden'));
  for (const key in panels) panels[key].state = null;
  refreshJobState();
  selectTab(TWEET_URL_RE.test(tab.url) ? 'twitter'
    : INSTAGRAM_URL_RE.test(tab.url) ? 'instagram'
      : TIKTOK_URL_RE.test(tab.url) ? 'tiktok'
        : activeTab);
}

// Tab events arrive in bursts (activate + url + load), so settle briefly before reloading.
function queueFollow(tab, force) {
  clearTimeout(followTimer);
  followTimer = setTimeout(() => followTab(tab, force), 250);
}

function followWindowTab(windowId) {
  if (windowId === browser.windows.WINDOW_ID_NONE) return;
  Promise.all([browser.windows.get(windowId), browser.tabs.query({ active: true, windowId })])
    .then(([win, tabs]) => { if (win.type === 'normal' && tabs[0]) queueFollow(tabs[0]); })
    .catch(() => {});
}

const followListeners = {
  activated: ({ windowId }) => followWindowTab(windowId),
  focused: followWindowTab,
  updated: (tabId, info, tab) => {
    if (tabId !== currentTabId || !(info.url || info.status === 'complete')) return;
    queueFollow(tab, info.status === 'complete' && activeTab === 'web'); // a finished load: rescan the page
  },
};

function setFollowing(on) {
  following = on;
  followBtn.setAttribute('aria-pressed', String(on));
  followBtn.title = on ? 'Following the tab you are viewing (click to stop)' : 'Follow the tab you are viewing';
  const method = on ? 'addListener' : 'removeListener';
  browser.tabs.onActivated[method](followListeners.activated);
  browser.tabs.onUpdated[method](followListeners.updated);
  browser.windows.onFocusChanged[method](followListeners.focused);
}

followBtn.addEventListener('click', () => {
  if (following) {
    setFollowing(false);
    browser.storage.local.set({ followTab: false });
    return;
  }
  // permissions.request needs the user gesture, so it is the first call in the handler.
  browser.permissions.request(ALL_URLS).then((granted) => {
    if (!granted) {
      followBtn.title = 'Following needs permission to read the tabs you switch to';
      return;
    }
    browser.storage.local.set({ followTab: true });
    setFollowing(true);
  }).catch(() => {});
});

function setPinned(on) {
  pinBtn.setAttribute('aria-pressed', String(on));
  pinBtn.title = on ? 'Always on top (click to release)' : 'Keep this window on top';
}

// The host finds this window by a token in its title, so the title carries one only briefly.
function pinWindow(on) {
  const token = 'pin' + Math.random().toString(36).slice(2, 8);
  const title = document.title;
  document.title = title + ' ' + token;
  return new Promise((resolve) => setTimeout(resolve, 200))
    .then(() => send({ type: 'pinWindow', token, pinned: on }))
    .finally(() => { document.title = title; });
}

pinBtn.addEventListener('click', () => {
  const on = pinBtn.getAttribute('aria-pressed') !== 'true';
  pinBtn.disabled = true;
  pinWindow(on)
    .then(() => {
      setPinned(on);
      browser.storage.local.set({ pinTop: on });
    })
    .catch((err) => { pinBtn.title = 'Could not keep the window on top: ' + err.message; })
    .finally(() => { pinBtn.disabled = false; });
});

if (detachedTabId) {
  if (!/win/i.test(navigator.platform)) pinBtn.classList.add('hidden'); // the host only pins on Windows
  Promise.all([browser.storage.local.get(['followTab', 'pinTop']), browser.permissions.contains(ALL_URLS)])
    .then(([s, granted]) => {
      if (granted && s.followTab !== false) setFollowing(true);
      if (s.pinTop && !pinBtn.classList.contains('hidden')) pinWindow(true).then(() => setPinned(true)).catch(() => {});
    })
    .catch(() => {});
}

// ------------------------------------------------------------------ theme

const themeToggleBtn = $('theme-toggle');
const systemDark = matchMedia('(prefers-color-scheme: dark)');
let themePref = 'system';

function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  const isDark = theme === 'dark';
  themeToggleBtn.title = isDark ? 'Switch to light mode' : 'Switch to dark mode';
}

// 'system' follows the OS (and tracks it live); 'light' / 'dark' are fixed.
function applyThemePref(pref) {
  themePref = pref;
  applyTheme(pref === 'system' ? (systemDark.matches ? 'dark' : 'light') : pref);
}

systemDark.addEventListener('change', () => {
  if (themePref === 'system') applyThemePref('system');
});

themeToggleBtn.addEventListener('click', () => {
  const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
  applyThemePref(next);
  $('set-theme').value = next;
  browser.storage.local.set({ theme: next });
});

// ------------------------------------------------------------------- font

// 'system' removes the attribute, so the stack in popup.css's :root applies.
function applyFontPref(pref) {
  if (!pref || pref === 'system') document.documentElement.removeAttribute('data-font');
  else document.documentElement.setAttribute('data-font', pref);
}

// ------------------------------------------------------------------- init

// "Open on tab" setting; Auto opens a tweet link on the Twitter tab, anything else on YouTube.
function startTab(url, pref) {
  if (pref && pref !== 'auto' && panels[pref]) return pref;
  return TWEET_URL_RE.test(url) ? 'twitter'
    : INSTAGRAM_URL_RE.test(url) ? 'instagram'
      : TIKTOK_URL_RE.test(url) ? 'tiktok'
        : 'youtube';
}

function init() {
  const stored = browser.storage.local.get(['theme', 'font', 'defaultTab']);
  stored.then((s) => {
    applyThemePref(s.theme || 'system');
    applyFontPref(s.font);
  });

  Promise.all([stored, currentTab()]).then(async ([s, tab]) => {
    const url = tab.url;
    currentTabUrlValue = url;
    currentTabId = tab.id;
    // A missing/stale background must not leave the popup stuck on "Loading…".
    const state = readJobState(await send({ type: 'getJob', tabUrl: url }).catch(() => null));
    lastJob = state.job;
    queue = state.queue;
    renderQueue();
    selectTab(startTab(url, s.defaultTab));
  }).catch((err) => {
    panelError('youtube', { message: 'Could not start: ' + err.message, hint: 'Reload the extension or restart the browser.' });
  });
}

// twitter.js registers panels.twitter at script load; init runs after both.
document.addEventListener('DOMContentLoaded', init);
