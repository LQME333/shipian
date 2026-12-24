// Run with: node --test test/lib.test.js
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { parseVideoUrl, pickStreams, sign } from '../lib/bili.js';
import { LANGUAGES, pickLanguage, setLanguage, t } from '../lib/i18n.js';
import { md5 } from '../lib/md5.js';
import { fileName, formatBytes, formatClock, formatLeft, jobLabel, planRanges, qualityName, safeName } from '../lib/text.js';

setLanguage('zh');

test('md5 matches Node for every length around block edges', () => {
  for (let i = 0; i < 200; i++) {
    const text = '视a😀'.repeat(i % 9) + 'x'.repeat(i);
    assert.equal(md5(text), createHash('md5').update(text).digest('hex'));
  }
});

test('sign sorts, strips and hashes as Bilibili expects', () => {
  // Published example from the bilibili-API-collect documentation.
  assert.equal(
    sign({ foo: '114', bar: '514', zab: 1919810 }, 'ea1db124af3c7062474693fa704f4ff8', 1702204169),
    'bar=514&foo=114&wts=1702204169&zab=1919810&w_rid=8f6f2b5b3d485fe1886cec6a0be8c5d4',
  );
});

test('parseVideoUrl', () => {
  const bv = 'BV1Uz421h7ZJ';
  const cases = [
    [`https://www.bilibili.com/video/${bv}/?spm_id_from=333.337`, { bvid: bv, page: 1 }],
    [`https://www.bilibili.com/video/${bv}?p=3`, { bvid: bv, page: 3 }],
    [`https://m.bilibili.com/video/${bv}`, { bvid: bv, page: 1 }],
    ['https://www.bilibili.com/video/av170001', { aid: '170001', page: 1 }],
    [`https://www.bilibili.com/list/watchlater?oid=1&bvid=${bv}&p=2`, { bvid: bv, page: 2 }],
    [`https://www.bilibili.com/video/${bv}?p=-4`, { bvid: bv, page: 1 }],
    [`https://www.bilibili.com/es/video/${bv}/?p=2`, { bvid: bv, page: 2 }],
    [`https://www.bilibili.com/zh-hans/video/${bv}`, { bvid: bv, page: 1 }],
    [`https://www.bilibili.com/en/list/1?bvid=${bv}`, { bvid: bv, page: 1 }],
    ['https://www.bilibili.com/es/', null],
    ['https://www.bilibili.com/', null],
    ['https://www.bilibili.com/bangumi/play/ep1', null],
    [`https://evilbilibili.com/video/${bv}`, null],
    ['chrome://newtab/', null],
    ['', null],
  ];
  for (const [url, expected] of cases) assert.deepEqual(parseVideoUrl(url), expected, url);
});

test('safeName gives names Windows and macOS accept', () => {
  assert.equal(safeName('a<b>:"/\\|?*c'), 'a b c');
  assert.equal(safeName('  ..结尾有点... '), '结尾有点');
  assert.equal(safeName('CON'), '_CON');
  assert.equal(safeName('nul.tar'), '_nul.tar');
  assert.equal(safeName('\u202e\u200b\n'), 'video');
  assert.equal(safeName('???', 'BV1'), 'BV1');
  const long = safeName('👨‍👩‍👧‍👦字'.repeat(80));
  assert.ok(new TextEncoder().encode(long).length <= 180);
  assert.ok(!long.includes('\ufffd') && long.isWellFormed());
});

test('fileName keeps parts in order', () => {
  const job = { bvid: 'BV1', title: '课程', part: '第一课', page: 3, pages: 12, kind: 'video', quality: 80 };
  assert.equal(fileName(job), '课程 P03 第一课 [1080P].mp4');
  assert.equal(fileName({ ...job, pages: 1, kind: 'audio' }), '课程 [声音].m4a');
  assert.equal(fileName({ ...job, pages: 1, kind: 'audio', hires: true }), '课程 [Hi-Res 声音].flac');
});

test('labels describe what was saved, not what was asked for', () => {
  assert.deepEqual([qualityName(120), qualityName(120, 60), qualityName(116, 60), qualityName(80, 59.94), qualityName(80, 30)], ['4K', '4K 60帧', '1080P 60帧', '1080P 60帧', '1080P']);
  const asked = { kind: 'video', quality: 120, fps: 60, hires: true };
  assert.equal(jobLabel(asked), '4K 60帧 Hi-Res');
  assert.equal(jobLabel({ ...asked, got: { quality: 80, fps: 30, hires: false } }), '1080P');
  assert.equal(jobLabel({ kind: 'video', quality: 120 }), '4K'); // Saved by version 1.0.
});

test('planRanges covers every byte exactly once and never leaves an end open', () => {
  for (const [total, chunk, from] of [[10, 3, 0], [9, 3, 3], [1, 5, 0], [5, 5, 5], [1048577, 1048576, 262144]]) {
    let at = from;
    for (const [start, end] of planRanges(total, chunk, from)) {
      assert.equal(start, at);
      assert.ok(end >= start && end < total);
      at = end + 1;
    }
    assert.equal(at, Math.max(from, total));
  }
});

test('pickStreams prefers H.264, own servers and the best audio', () => {
  const make = (id, codecs, ...urls) => ({ id, codecs, bandwidth: id, baseUrl: urls[0], backupUrl: urls.slice(1) });
  const own = 'https://upos-sz-mirrorcos.bilivideo.com/a';
  const peer = 'https://xy1x2x3x4xy.mcdn.bilivideo.cn/a';
  const { video, audio } = pickStreams({
    video: [make(80, 'hev1.1', own), make(80, 'avc1.64', peer, own), make(120, 'av01.0', own), make(126, 'dvh1', own), make(32, 'avc1', peer)],
    audio: [make(1, 'mp4a.40.2', own), make(9, 'mp4a.40.2', own), make(99, 'ec-3', own)],
  });
  assert.deepEqual(video.map((s) => [s.id, s.codecs, s.urls]), [[120, 'av01.0', [own]], [80, 'avc1.64', [own]], [32, 'avc1', [peer]]]);
  assert.equal(audio.id, 9);
  assert.deepEqual(pickStreams({ video: [], audio: null }), { video: [], audio: null, hires: null });
  assert.equal(pickStreams({ video: [], flac: { display: true, audio: null } }).hires, null);
  assert.equal(pickStreams({ video: [], flac: { display: true, audio: make(30251, 'fLaC', own) } }).hires.id, 30251);
});

test('formatting', () => {
  assert.deepEqual([0, 900, 5_300_000, 48_200_000, 2.5e9].map(formatBytes), ['0 MB', '1 KB', '5.3 MB', '48 MB', '2.50 GB']);
  assert.deepEqual([5, 125, 3725].map(formatClock), ['0:05', '2:05', '1:02:05']);
  assert.deepEqual([0.2, 59, 600, 5400, Infinity].map(formatLeft), ['剩 1 秒', '剩 59 秒', '剩 10 分钟', '剩 1.5 小时', '']);
});

test('every language has the same texts with the same placeholders', () => {
  const holes = (text) => (text.match(/\{\w+\}/g) ?? []).sort().join();
  for (const [code, texts] of Object.entries(LANGUAGES)) {
    assert.deepEqual(Object.keys(texts), Object.keys(LANGUAGES.zh), code);
    for (const key of Object.keys(texts)) assert.equal(holes(texts[key]), holes(LANGUAGES.zh[key]), `${code}.${key}`);
  }
});

test('every key used in the code exists, and no text is left behind', async () => {
  const { readFile } = await import('node:fs/promises');
  for (const name of ['background.js', 'offscreen.js', 'popup.js', 'popup.html', 'worker.js', 'lib/bili.js', 'lib/text.js']) {
    const source = await readFile(new URL(`../${name}`, import.meta.url), 'utf8');
    const direct = source.matchAll(/(?:\bt\(|UserError\(|key: |data-t=)['"](\w+)['"]/g);
    const errors = source.matchAll(/'(err[A-Z]\w+)'/g);
    for (const [, key] of [...direct, ...errors]) assert.ok(key in LANGUAGES.zh, `${name}: ${key}`);
    assert.ok(!/[\u4e00-\u9fff]/.test(source), `${name} still has Chinese text`);
  }
});

test('language choice', () => {
  const cases = [
    ['auto', 'es-ES', 'es'], ['auto', 'zh-CN', 'zh'], ['auto', 'zh-TW', 'zh'], ['auto', 'en-GB', 'en'], ['auto', 'fr', 'en'],
    ['auto', '', 'en'], ['zh', 'es-ES', 'zh'], [undefined, 'es', 'es'], ['xx', 'es', 'es'],
  ];
  for (const [setting, browser, expected] of cases) assert.equal(pickLanguage(setting, browser), expected, `${setting} ${browser}`);
  setLanguage('es');
  assert.equal(qualityName(116, 60), '1080P 60 fps');
  assert.equal(qualityName(112), '1080P alta tasa');
  assert.equal(t('saved', { size: '3.25 GB' }), 'Guardado, 3.25 GB');
  setLanguage('zh');
});
