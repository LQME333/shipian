// Keeps the download list and decides what runs next. The list lives in storage,
// because Chrome can stop this script at any time and start it again later.
import { loadLanguage } from './lib/i18n.js';
import { extension, fileName } from './lib/text.js';

const RUNNING = ['downloading', 'offline', 'combining', 'saving'];
const KEEP = 30;

// Changes are applied one after another, so two messages can never overwrite each other.
let chain = Promise.resolve();
const change = (task) => (chain = chain.then(task).catch((error) => console.error(error)));

const load = async () => (await chrome.storage.local.get({ jobs: [] })).jobs;
const save = (jobs) => chrome.storage.local.set({ jobs });
const setLive = (live) => chrome.storage.session.set({ live });
const toOffscreen = (message) => chrome.runtime.sendMessage({ to: 'offscreen', ...message });

async function hasOffscreen() {
  return (await chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] })).length > 0;
}

async function ensureOffscreen() {
  if (await hasOffscreen()) return;
  await chrome.offscreen.createDocument({
    url: 'offscreen.html',
    reasons: ['WORKERS', 'BLOBS'],
    justification: 'Downloads a video in the background and joins its picture and sound into one file',
  });
}

/** The video servers expect requests to come from bilibili.com. */
function setHeaders() {
  return chrome.declarativeNetRequest.updateSessionRules({
    removeRuleIds: [1],
    addRules: [{
      id: 1,
      condition: {
        initiatorDomains: [chrome.runtime.id],
        requestDomains: ['bilibili.com', 'bilivideo.com', 'bilivideo.cn', 'akamaized.net'],
        resourceTypes: ['xmlhttprequest', 'other'],
      },
      action: {
        type: 'modifyHeaders',
        requestHeaders: [
          { header: 'referer', operation: 'set', value: 'https://www.bilibili.com/' },
          { header: 'origin', operation: 'set', value: 'https://www.bilibili.com' },
        ],
      },
    }],
  });
}

async function badge(text, color = '#14213A') {
  await chrome.action.setBadgeBackgroundColor({ color });
  await chrome.action.setBadgeTextColor({ color: '#FFFFFF' });
  await chrome.action.setBadgeText({ text });
}

function trim(jobs) {
  const busy = jobs.filter((j) => j.state === 'waiting' || RUNNING.includes(j.state));
  const past = jobs.filter((j) => !busy.includes(j)).slice(0, KEEP);
  return jobs.filter((j) => busy.includes(j) || past.includes(j));
}

/** Starts the next waiting job, or puts the hidden page away when there is nothing left. */
async function next() {
  const jobs = await load();
  if (jobs.some((j) => RUNNING.includes(j.state))) return;
  const job = jobs.findLast((j) => j.state === 'waiting');
  if (!job) {
    await setLive(null);
    if (await hasOffscreen()) await chrome.offscreen.closeDocument().catch(() => {});
    return;
  }
  job.state = 'downloading';
  await save(jobs);
  await setLive({ id: job.id, received: 0, total: 0, speed: 0 });
  await badge('0%');
  try {
    await ensureOffscreen();
    await toOffscreen({ type: 'run', job });
  } catch (error) {
    console.error(error);
    await finish(job.id, { state: 'failed', error: { key: 'errStart' } });
  }
}

async function finish(id, result) {
  const jobs = await load();
  const job = jobs.find((j) => j.id === id);
  if (job) {
    Object.assign(job, result);
    await save(trim(jobs));
  }
  if (await hasOffscreen()) await toOffscreen({ type: 'stop', id }).catch(() => {});
  if (result.state === 'done') await badge('✓', '#1F7A4D');
  else await badge('!', '#B3261E');
  await next();
}

const actions = {
  async add({ jobs: added }) {
    const jobs = await load();
    for (const job of added) {
      const same = (j) => j.cid === job.cid && j.kind === job.kind && j.quality === job.quality && Boolean(j.hires) === Boolean(job.hires);
      if (jobs.some((j) => same(j) && (j.state === 'waiting' || RUNNING.includes(j.state)))) continue;
      jobs.unshift({ ...job, id: crypto.randomUUID(), state: 'waiting' });
    }
    await save(jobs);
    await next();
  },
  async retry({ id }) {
    const jobs = await load();
    const index = jobs.findIndex((j) => j.id === id && j.state === 'failed');
    if (index < 0) return;
    const [job] = jobs.splice(index, 1);
    jobs.unshift({ ...job, id: crypto.randomUUID(), state: 'waiting', message: undefined, error: undefined, downloadId: undefined, got: undefined });
    await save(jobs);
    await next();
  },
  async remove({ id }) {
    const jobs = await load();
    const job = jobs.find((j) => j.id === id);
    if (!job) return;
    await save(jobs.filter((j) => j !== job));
    if (!RUNNING.includes(job.state)) return;
    if (job.downloadId) await chrome.downloads.cancel(job.downloadId).catch(() => {});
    if (await hasOffscreen()) await toOffscreen({ type: 'stop', id }).catch(() => {});
    await badge('');
    await next();
  },
  async clear() {
    await save((await load()).filter((j) => j.state === 'waiting' || RUNNING.includes(j.state)));
  },
  async seen() {
    if (!(await load()).some((j) => RUNNING.includes(j.state))) await badge('');
  },

  // Sent by the hidden page.
  async progress({ id, phase, received, total, speed }) {
    const jobs = await load();
    const job = jobs.find((j) => j.id === id);
    if (!job || !RUNNING.includes(job.state)) return;
    if (job.state !== phase) {
      job.state = phase;
      await save(jobs);
    }
    if (phase !== 'downloading') return;
    await setLive({ id, received, total, speed });
    await badge(total ? `${Math.floor((received / total) * 100)}%` : '0%');
  },
  async ready({ id, url, size, got }) {
    const jobs = await load();
    const job = jobs.find((j) => j.id === id);
    if (!job) return;
    Object.assign(job, { state: 'saving', size, got });
    await save(jobs);
    const options = { url, conflictAction: 'uniquify', saveAs: false };
    await loadLanguage();
    try {
      job.downloadId = await chrome.downloads
        .download({ ...options, filename: fileName(job) })
        // If the system still refuses the title, the video number always works.
        .catch(() => chrome.downloads.download({ ...options, filename: `${job.bvid}-P${job.page}.${extension(job)}` }));
      await save(jobs);
      await settle(job.downloadId);
    } catch (error) {
      console.error(error);
      await finish(id, { state: 'failed', error: { key: 'errSave' } });
    }
  },
  async failed({ id, error }) {
    if ((await load()).some((j) => j.id === id)) await finish(id, { state: 'failed', error });
  },
};

/** Closes a job once Chrome has finished writing its file. */
async function settle(downloadId) {
  const job = (await load()).find((j) => j.downloadId === downloadId && j.state === 'saving');
  if (!job) return;
  const [item] = downloadId ? await chrome.downloads.search({ id: downloadId }) : [];
  if (item?.state === 'complete') return finish(job.id, { state: 'done' });
  if (item?.state === 'in_progress') return;
  const key = item?.error === 'USER_CANCELED' ? 'errSaveCancelled' : 'errWrite';
  await finish(job.id, { state: 'failed', error: { key } });
}

async function openPopup(tab) {
  try {
    await chrome.action.openPopup({ windowId: tab.windowId });
  } catch {
    // Older Chrome versions cannot open the popup from a page button.
    const url = `popup.html?url=${encodeURIComponent(tab.url)}`;
    await chrome.windows.create({ url, type: 'popup', width: 756, height: 640 });
  }
}

chrome.runtime.onMessage.addListener((message, sender) => {
  if (message.to !== 'background') return;
  if (message.type === 'open') openPopup(sender.tab);
  else if (Object.hasOwn(actions, message.type)) change(() => actions[message.type](message));
});

// Versions before 1.2 were only in Chinese. Whoever used them keeps Chinese until they choose otherwise.
chrome.runtime.onInstalled.addListener(({ reason, previousVersion }) => {
  if (reason !== 'update' || !/^1\.[01]\./.test(previousVersion ?? '')) return;
  change(async () => {
    const { language } = await chrome.storage.local.get('language');
    if (!language) await chrome.storage.local.set({ language: 'zh' });
  });
});

chrome.downloads.onChanged.addListener(({ id, state }) => {
  if (state) change(() => settle(id));
});

// Picks up after Chrome restarted this script, or after the whole browser was closed.
change(async () => {
  await setHeaders();
  const jobs = await load();
  const running = jobs.filter((j) => RUNNING.includes(j.state));
  if (running.length && !(await hasOffscreen())) {
    for (const job of running) {
      const [item] = job.downloadId ? await chrome.downloads.search({ id: job.downloadId }) : [];
      if (item?.state === 'complete') job.state = 'done';
      else Object.assign(job, { state: 'failed', error: { key: 'errClosed' } });
    }
    await save(jobs);
    await badge('');
  }
  for (const job of running) if (job.state === 'saving') await settle(job.downloadId);
  await next();
});
