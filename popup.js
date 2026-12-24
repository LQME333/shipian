import { getPlay, getVideo, parseVideoUrl, UserError } from './lib/bili.js';
import { LANGUAGE_NAMES, loadLanguage, t } from './lib/i18n.js';
import { formatBytes, formatClock, formatLeft, jobLabel, qualityName } from './lib/text.js';

const $ = (selector, root = document) => root.querySelector(selector);
const localize = (root) => {
  for (const node of root.querySelectorAll('[data-t]')) node.textContent = t(node.dataset.t);
  return root;
};
const view = (id) => localize($(`#${id}`).content.cloneNode(true));
const send = (message) => chrome.runtime.sendMessage({ to: 'background', ...message }).catch(() => {});
const BUSY = ['downloading', 'offline', 'combining', 'saving'];
const AUDIO = 'audio';

let video;
let part;
let play;
let prefer;
let preferHires;
let jobs = [];
let live = null;

const smallCover = (url, width) => (/^https:\/\/[^/]+\.hdslb\.com\//.test(url) ? `${url}@${width}w.webp` : url);

function setCover(frame, url, width) {
  for (const img of frame.querySelectorAll('img')) {
    img.src = smallCover(url, width);
    img.onerror = () => img.remove();
  }
}

function notice(title, text, action) {
  const node = view('notice-view');
  $('h1', node).textContent = title;
  $('p', node).textContent = text;
  if (action) {
    const button = $('button', node);
    button.hidden = false;
    $('b', button).textContent = action.label;
    button.onclick = action.run;
  }
  $('#video').replaceChildren(node);
  paintJobs();
}

function choice() {
  return $('.quality input:checked')?.value;
}

const wantsHires = () => Boolean(play?.hires) && $('.sound input:checked').value === 'hires';

function sizeOf(value) {
  const picture = play.video.find((s) => String(s.id) === value);
  const sound = wantsHires() ? play.hires : play.audio;
  return (((picture?.bandwidth ?? 0) + (sound?.bandwidth ?? 0)) * play.duration) / 8;
}

function paintButton() {
  const value = choice();
  if (!play || !value) return;
  const running = jobs.some((j) => matches(j, value) && (j.state === 'waiting' || BUSY.includes(j.state)));
  const button = $('form .go');
  button.disabled = running;
  $('b', button).textContent = running ? t('inList') : value === AUDIO ? t('downloadSound') : t('download', { name: nameOf(value) });
  $('span', button).textContent = running ? '' : t('about', { size: formatBytes(sizeOf(value)) });
}

const nameOf = (value) => qualityName(+value, play.video.find((s) => String(s.id) === value)?.fps);

const matches = (job, value) =>
  job.cid === part.cid && Boolean(job.hires) === wantsHires() && (value === AUDIO ? job.kind === 'audio' : job.kind === 'video' && String(job.quality) === value);

/** Shows progress of the current video on its own cover. */
function paintCover() {
  const frame = $('figure.cover');
  if (!frame || !part) return;
  const job = jobs.find((j) => j.cid === part.cid && BUSY.includes(j.state));
  paintFrame(frame, job);
}

function paintFrame(frame, job) {
  const busy = Boolean(job) && ['downloading', 'offline'].includes(job.state);
  frame.classList.toggle('busy', busy);
  frame.classList.toggle('failed', job?.state === 'failed');
  const share = busy ? (live?.id === job.id && live.total ? live.received / live.total : 0) : job?.state === 'waiting' ? 0 : 1;
  frame.style.setProperty('--at', `${(share * 100).toFixed(2)}%`);
}

async function loadPart(page) {
  part = video.parts.find((p) => p.page === page) ?? video.parts[0];
  play = undefined;
  const form = $('form');
  const wanted = part;
  $('figcaption').textContent = formatClock(part.duration);
  $('.go', form).disabled = true;
  $('.go b', form).textContent = t('readingQuality');
  $('.go span', form).textContent = '';
  let result;
  try {
    result = await getPlay({ bvid: video.bvid, cid: part.cid });
  } catch (error) {
    if (part === wanted) fail(error);
    return;
  }
  if (part !== wanted) return;
  play = result;

  const options = play.video.map((s) => [String(s.id), qualityName(s.id, s.fps)]);
  if (play.audio || play.hires) options.push([AUDIO, t('soundOnly')]);
  const fallback = options.find(([v]) => v !== AUDIO && +v <= 116)?.[0] ?? options[0][0];
  const selected = options.some(([v]) => v === prefer) ? prefer : fallback;
  $('.quality .choices', form).replaceChildren(
    ...options.map(([value, label]) => {
      const box = document.createElement('label');
      const input = Object.assign(document.createElement('input'), { type: 'radio', name: 'quality', value, checked: value === selected });
      const text = Object.assign(document.createElement('span'), { textContent: label });
      box.append(input, text);
      return box;
    }),
  );
  $('.sound', form).hidden = !play.hires;
  $(`.sound input[value=${play.hires && preferHires ? 'hires' : 'normal'}]`, form).checked = true;
  const hint = $('.hint', form);
  const best = play.locked.find((q) => (play.signedIn ? true : q <= 80)) ?? play.locked[0];
  const locked = [best && qualityName(best), play.hiresLocked && t('hiresSound')].filter(Boolean).join(t('and'));
  hint.hidden = !locked;
  if (play.signedIn) hint.textContent = t('needPremium', { name: locked });
  else hint.textContent = best ? t('needSignIn', { name: qualityName(best) }) : t('hiresNeedsAccount');
  paintButton();
  paintCover();
}

const toJob = (p, value) => ({
  bvid: video.bvid, cid: p.cid, page: p.page, pages: video.parts.length, title: video.title, part: p.name,
  cover: video.cover, duration: p.duration, kind: value === AUDIO ? 'audio' : 'video', quality: value === AUDIO ? 0 : +value,
  fps: play.video.find((s) => String(s.id) === value)?.fps ?? 0, hires: wantsHires(),
});

function showVideo(page) {
  const node = view('video-view');
  setCover($('.frame', node), video.cover, 760);
  $('h1', node).textContent = video.title;
  $('h1', node).title = video.title;
  $('.owner', node).textContent = video.owner;
  const form = $('form', node);
  if (video.parts.length > 1) {
    const select = $('select', form);
    $('.part', form).hidden = false;
    select.append(...video.parts.map((p) => new Option(`P${p.page}  ${p.name}`, p.page)));
    select.value = page;
    select.onchange = () => loadPart(+select.value);
    const all = $('.all', form);
    all.hidden = false;
    all.textContent = t('all', { n: video.parts.length });
    all.onclick = () => {
      if (choice()) send({ type: 'add', jobs: video.parts.map((p) => toJob(p, choice())) });
    };
  }
  form.onchange = ({ target }) => {
    if (target.name === 'quality') prefer = choice();
    else if (target.name === 'sound') preferHires = wantsHires();
    else return;
    chrome.storage.local.set({ prefer, preferHires });
    paintButton();
  };
  form.onsubmit = (event) => {
    event.preventDefault();
    if (play && choice()) send({ type: 'add', jobs: [toJob(part, choice())] });
  };
  $('#video').replaceChildren(node);
  loadPart(page);
}

function fail(error) {
  if (!(error instanceof UserError)) console.error(error);
  const { key, values } = error.shown ?? { key: 'errUnknown' };
  notice(t('cannotRead'), t(key, values), { label: t('readAgain'), run: start });
}

function describe(job) {
  if (['waiting', 'offline', 'combining', 'saving'].includes(job.state)) return t(job.state);
  if (job.state === 'failed') return job.error ? t(job.error.key, job.error.values) : job.message;
  if (job.state === 'done') return t('saved', { size: formatBytes(job.size) });
  if (live?.id !== job.id || !live.total) return t('connecting');
  const parts = [`${Math.floor((live.received / live.total) * 100)}%`];
  if (live.speed > 0) parts.push(t('perSecond', { size: formatBytes(live.speed) }), formatLeft((live.total - live.received) / live.speed));
  return parts.join('  ');
}

/** What is running comes first, then what runs next, then what is finished. */
function inOrder(list) {
  const running = list.filter((j) => BUSY.includes(j.state));
  const waiting = list.filter((j) => j.state === 'waiting').reverse();
  return [...running, ...waiting, ...list.filter((j) => ['done', 'failed'].includes(j.state))];
}

const rows = new Map();

function row(job) {
  const node = view('job-view').firstElementChild;
  setCover($('.frame', node), job.cover, 160);
  const name = job.pages > 1 ? `P${job.page} ${job.part || job.title}` : job.title;
  $('.words b', node).textContent = name;
  $('.words b', node).title = name;
  $('.drop', node).onclick = () => send({ type: 'remove', id: job.id });
  return node;
}

function paintJobs() {
  for (const [id, node] of rows) {
    if (jobs.some((j) => j.id === id)) continue;
    node.remove();
    rows.delete(id);
  }
  inOrder(jobs).forEach((job, index) => {
    const node = rows.get(job.id) ?? row(job);
    rows.set(job.id, node);
    if ($('#jobs').children[index] !== node) $('#jobs').insertBefore(node, $('#jobs').children[index] ?? null);
    node.className = job.state;
    paintFrame($('.frame', node), job);
    const text = describe(job);
    const status = $('[role=status]', node);
    if (status.textContent !== text) status.textContent = text;
    $('.words i', node).textContent = jobLabel(job);
    const act = $('.act', node);
    act.hidden = !['done', 'failed'].includes(job.state);
    act.textContent = t(job.state === 'done' ? 'show' : 'retry');
    act.onclick = () => (job.state === 'done' ? reveal(job, node) : send({ type: 'retry', id: job.id }));
    const active = job.state === 'waiting' || BUSY.includes(job.state);
    $('.drop', node).title = t(active ? 'cancel' : 'remove');
    $('.drop', node).setAttribute('aria-label', t(active ? 'cancel' : 'remove'));
  });
  $('#empty').hidden = jobs.length > 0;
  document.body.classList.toggle('bare', !jobs.length && Boolean($('.notice')));
  $('#clear').hidden = !jobs.some((j) => ['done', 'failed'].includes(j.state));
}

async function reveal(job, node) {
  const [item] = await chrome.downloads.search({ id: job.downloadId });
  if (item?.exists) chrome.downloads.show(job.downloadId);
  else $('[role=status]', node).textContent = t('gone');
}

function paint() {
  paintJobs();
  if (!part) return;
  paintCover();
  paintButton();
}

async function start() {
  const given = new URLSearchParams(location.search).get('url');
  const [tab] = given ? [{ url: given }] : await chrome.tabs.query({ active: true, currentWindow: true });
  const target = parseVideoUrl(tab?.url ?? '');
  if (!target) {
    notice(t('noVideo'), t('noVideoHelp'), {
      label: t('goToBili'),
      run: () => chrome.tabs.create({ url: 'https://www.bilibili.com/' }),
    });
    return;
  }
  try {
    video = await getVideo(target);
    if (!video.parts.length) throw new UserError('errNothing');
    showVideo(Math.min(target.page, video.parts.length));
  } catch (error) {
    fail(error);
  }
}

chrome.storage.onChanged.addListener((changes) => {
  if (changes.jobs) jobs = changes.jobs.newValue ?? [];
  if (changes.live) live = changes.live.newValue ?? null;
  if (changes.jobs || changes.live) paint();
});

const { setting, language } = await loadLanguage();
document.documentElement.lang = language;
localize(document);
document.title = chrome.i18n.getMessage('name');
$('#language').append(new Option(t('auto'), 'auto'), ...Object.entries(LANGUAGE_NAMES).map(([code, name]) => new Option(name, code)));
$('#language').value = setting;
$('#language').onchange = async (event) => {
  await chrome.storage.local.set({ language: event.target.value });
  location.reload();
};

$('#clear').onclick = () => send({ type: 'clear' });
({ jobs, prefer, preferHires } = await chrome.storage.local.get({ jobs: [], prefer: null, preferHires: false }));
({ live } = await chrome.storage.session.get({ live: null }));
paintJobs();
send({ type: 'seen' });
start();
