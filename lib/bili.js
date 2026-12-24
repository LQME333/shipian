import { md5 } from './md5.js';
import { isKnownQuality } from './text.js';

/** An error that can be shown to the person. The key names a text in i18n.js. */
export class UserError extends Error {
  constructor(key, values) {
    super(key);
    this.shown = { key, values };
  }
}

/** Reads the video id and part number from a Bilibili address, or returns null. */
export function parseVideoUrl(address) {
  let url;
  try {
    url = new URL(address);
  } catch {
    return null;
  }
  if (!/(^|\.)bilibili\.com$/.test(url.hostname)) return null;
  // Outside China the address can carry a language, as in /es/video/BV…
  const pathname = url.pathname.replace(/^\/[a-z]{2}(-[a-z]{2,4})?(?=\/)/i, '');
  const path = pathname.match(/^\/(?:s\/)?video\/(?:(BV[0-9A-Za-z]{10})|av(\d+))(?:\/|$)/i);
  const page = Math.max(1, parseInt(url.searchParams.get('p'), 10) || 1);
  if (path) {
    return path[1] ? { bvid: `BV${path[1].slice(2)}`, page } : { aid: path[2], page };
  }
  const listed = url.searchParams.get('bvid');
  if (/^\/(list|medialist|festival)\//.test(pathname) && /^BV[0-9A-Za-z]{10}$/.test(listed ?? '')) {
    return { bvid: listed, page };
  }
  return null;
}

const MIXIN = [
  46, 47, 18, 2, 53, 8, 23, 32, 15, 50, 10, 31, 58, 3, 45, 35, 27, 43, 5, 49, 33, 9, 42, 19, 29, 28, 14, 39, 12, 38, 41, 13,
];

export function sign(params, key, now = Math.floor(Date.now() / 1000)) {
  const query = Object.entries({ ...params, wts: now })
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v).replace(/[!'()*]/g, ''))}`)
    .join('&');
  return `${query}&w_rid=${md5(query + key)}`;
}

async function request(url) {
  let response;
  for (let attempt = 1; !response; attempt++) {
    try {
      response = await fetch(url, { credentials: 'include', cache: 'no-store', signal: AbortSignal.timeout(12000) });
    } catch {
      if (attempt === 3) throw new UserError('errNetwork');
      await new Promise((resolve) => setTimeout(resolve, 800 * attempt));
    }
  }
  if (response.status === 412) throw new UserError('errBlocked');
  if (!response.ok) throw new UserError('errStatus', { status: response.status });
  try {
    return await response.json();
  } catch {
    throw new UserError('errUnreadable');
  }
}

function unwrap(body) {
  if (body.code === 0) return body.data;
  const known = {
    '-352': 'errBlocked',
    '-412': 'errBlocked',
    '-404': 'errMissing',
    '-403': 'errNoAccess',
    '-10403': 'errRegion',
    62002: 'errHidden',
    62004: 'errReview',
    62012: 'errPrivate',
    87007: 'errMembers',
    87008: 'errMembers',
  };
  if (known[body.code]) throw new UserError(known[body.code]);
  throw new UserError('errBili', { text: body.message || body.code });
}

let session;

/** Signing key and sign-in state. Cached for ten minutes. */
async function getSession() {
  if (session && Date.now() - session.at < 600000) return session;
  // Signed-out visitors get code -101 here, but the key is still included.
  const { data } = await request('https://api.bilibili.com/x/web-interface/nav');
  const stem = (url) => url.split('/').pop().split('.')[0];
  if (!data?.wbi_img) throw new UserError('errUnreadable');
  const raw = stem(data.wbi_img.img_url) + stem(data.wbi_img.sub_url);
  session = { at: Date.now(), key: MIXIN.map((i) => raw[i]).join(''), signedIn: Boolean(data.isLogin) };
  return session;
}

export async function getVideo({ bvid, aid }) {
  const { key } = await getSession();
  const query = sign(bvid ? { bvid } : { aid }, key);
  const data = unwrap(await request(`https://api.bilibili.com/x/web-interface/wbi/view?${query}`));
  return {
    bvid: data.bvid,
    title: data.title,
    owner: data.owner?.name ?? '',
    cover: String(data.pic ?? '').replace(/^http:/, 'https:'),
    parts: (data.pages ?? []).map((p) => ({ page: p.page, cid: p.cid, name: p.part, duration: p.duration })),
  };
}

const CODEC_ORDER = ['avc1', 'hev1', 'hvc1', 'av01'];
const codecRank = (s) => {
  const rank = CODEC_ORDER.indexOf(s.codecs.split('.')[0]);
  return rank < 0 ? CODEC_ORDER.length : rank;
};

function stream(s) {
  const all = [s.baseUrl ?? s.base_url, ...(s.backupUrl ?? s.backup_url ?? [])].filter(Boolean);
  // Peer-to-peer nodes use odd ports and drop out often, so prefer Bilibili's own servers.
  const urls = all.filter((u) => /^https:\/\/[^/:]+\.(bilivideo\.com|bilivideo\.cn|akamaized\.net)\//.test(u));
  const steady = urls.filter((u) => !/\.mcdn\./.test(u));
  const fps = parseFloat(s.frameRate ?? s.frame_rate) || 0;
  return { id: s.id, codecs: s.codecs, bandwidth: s.bandwidth, fps, urls: steady.length ? steady : urls };
}

/** Turns a play response into one stream per quality, preferring H.264, which plays everywhere. */
export function pickStreams(dash) {
  const best = new Map();
  for (const s of dash.video ?? []) {
    if (!isKnownQuality(s.id)) continue; // HDR and Dolby Vision need more than a plain MP4 copy.
    const current = best.get(s.id);
    if (!current || codecRank(s) < codecRank(current)) best.set(s.id, s);
  }
  const video = [...best.values()].sort((a, b) => b.id - a.id).map(stream).filter((s) => s.urls.length);
  const audio = (dash.audio ?? []).filter((s) => s.codecs.startsWith('mp4a')).sort((a, b) => b.bandwidth - a.bandwidth);
  // Lossless sound, present only when the video has it and the account may use it.
  const lossless = dash.flac?.audio ? stream(dash.flac.audio) : null;
  return {
    video,
    audio: audio.length ? stream(audio[0]) : null,
    hires: lossless?.urls.length ? lossless : null,
  };
}

export async function getPlay({ bvid, cid }) {
  const { key, signedIn } = await getSession();
  const query = sign({ bvid, cid, qn: 127, fnval: 4048, fnver: 0, fourk: 1 }, key);
  const data = unwrap(await request(`https://api.bilibili.com/x/player/wbi/playurl?${query}`));
  if (data.v_voucher) throw new UserError('errVerify');
  if (!data.dash) throw new UserError('errOldFormat');
  const picked = pickStreams(data.dash);
  if (!picked.video.length && !picked.audio) throw new UserError('errNothing');
  const top = picked.video[0]?.id ?? 0;
  const locked = (data.accept_quality ?? []).filter((q) => isKnownQuality(q) && q > top);
  const hiresLocked = Boolean(data.dash.flac?.display) && !picked.hires;
  return { ...picked, duration: data.dash.duration, signedIn, locked, hiresLocked };
}
