// Text helpers with no browser dependencies, so they can be tested in Node.
import { t } from './i18n.js';

const RESERVED = /^(con|prn|aux|nul|com\d|lpt\d)$/i;

/** Turns a video title into a file name that Windows, macOS and Chrome all accept. */
export function safeName(text, fallback = 'video') {
  let name = String(text ?? '')
    .normalize('NFC')
    .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g, '')
    .replace(/[<>:"/\\|?*~%]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[.\s]+|[.\s]+$/g, '');
  // File systems limit names in bytes, and a Chinese character takes three.
  const encoder = new TextEncoder();
  let kept = '';
  let size = 0;
  for (const { segment } of new Intl.Segmenter('zh', { granularity: 'grapheme' }).segment(name)) {
    size += encoder.encode(segment).length;
    if (size > 180) break;
    kept += segment;
  }
  name = kept.replace(/[.\s]+$/, '');
  if (!name) return fallback;
  return RESERVED.test(name.split('.')[0]) ? `_${name}` : name;
}

const QUALITY = {
  127: ['8K'], 120: ['4K'], 116: ['1080P', 60], 112: ['1080P', 0, 'highBitrate'], 80: ['1080P'],
  74: ['720P', 60], 64: ['720P'], 32: ['480P'], 16: ['360P'], 6: ['240P'],
};

export const isKnownQuality = (id) => id in QUALITY;

/** Names a quality, adding the frame rate when it is high. */
export function qualityName(id, fps = 0) {
  const [name, usualFps = 0, extra] = QUALITY[id] ?? [String(id)];
  const parts = [name];
  if (extra) parts.push(t(extra));
  if (Math.max(fps, usualFps) >= 50) parts.push(t('fps', { n: Math.round(fps || usualFps) }));
  return parts.join(' ');
}

/** What a job contains, in one short label: the saved result if there is one, else what was asked for. */
export function jobLabel(job) {
  const { quality, fps, hires } = job.got ?? job;
  if (job.kind === 'audio') return t(hires ? 'hiresSound' : 'soundLabel');
  return qualityName(quality, fps) + (hires ? ' Hi-Res' : '');
}

export function extension(job) {
  if (job.kind !== 'audio') return 'mp4';
  return (job.got ?? job).hires ? 'flac' : 'm4a';
}

export function fileName(job) {
  const ext = extension(job);
  let title = job.title;
  if (job.pages > 1) {
    const number = String(job.page).padStart(String(job.pages).length, '0');
    title = `${Array.from(safeName(job.title)).slice(0, 40).join('')} P${number}`;
    if (job.part && job.part !== job.title) title += ` ${job.part}`;
  }
  return `${safeName(title, job.bvid)} [${jobLabel(job)}].${ext}`;
}

export function formatBytes(bytes) {
  if (!(bytes > 0)) return '0 MB';
  if (bytes < 1e6) return `${Math.max(1, Math.round(bytes / 1e3))} KB`;
  if (bytes < 1e9) return `${(bytes / 1e6).toFixed(bytes < 1e7 ? 1 : 0)} MB`;
  return `${(bytes / 1e9).toFixed(2)} GB`;
}

export function formatClock(seconds) {
  const s = Math.max(0, Math.round(seconds || 0));
  const parts = [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60];
  if (!parts[0]) parts.shift();
  return parts.map((n, i) => (i ? String(n).padStart(2, '0') : n)).join(':');
}

export function formatLeft(seconds) {
  if (!Number.isFinite(seconds)) return '';
  if (seconds < 60) return t('secondsLeft', { n: Math.max(1, Math.round(seconds)) });
  if (seconds < 3600) return t('minutesLeft', { n: Math.round(seconds / 60) });
  return t('hoursLeft', { n: (seconds / 3600).toFixed(1) });
}

/** Splits a file into bounded ranges. The CDN rejects open-ended ones. */
export function planRanges(total, chunk, from = 0) {
  const ranges = [];
  for (let start = from; start < total; start += chunk) {
    ranges.push([start, Math.min(start + chunk, total) - 1]);
  }
  return ranges;
}
