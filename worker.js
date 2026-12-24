// Runs one job from start to finish: get the addresses, download, combine.
// Everything is written to the extension's private disk space, not kept in memory.
import {
  BlobSource, EncodedAudioPacketSource, EncodedPacketSink, EncodedVideoPacketSource, FlacOutputFormat, Input, MP4, Mp4OutputFormat, Output,
  StreamTarget,
} from './vendor/mediabunny.min.mjs';
import { getPlay, UserError } from './lib/bili.js';
import { planRanges } from './lib/text.js';

const PROBE = 256 * 1024;
const CHUNK = 1024 * 1024;
const WRITE_CHUNK = 4 * 1024 * 1024;
const SERVERS = 3;
const PARALLEL = { video: 6, audio: 2 }; // Connections to each server.
const STALL_MS = 20000;
const ANSWER_MS = 8000;
const PATIENCE_MS = 2000;
const ATTEMPTS = 12;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

onmessage = async ({ data: job }) => {
  try {
    postMessage({ type: 'ready', ...(await run(job)) });
  } catch (error) {
    console.error(error);
    let shown = { key: 'errCrash' };
    if (error instanceof UserError) shown = error.shown;
    else if (error?.name === 'QuotaExceededError') shown = { key: 'errSpace' };
    postMessage({ type: 'failed', error: shown });
  }
};

async function run(job) {
  const root = await navigator.storage.getDirectory();
  const folder = await root.getDirectoryHandle(job.id, { create: true });

  const wanted = await resolve(job);
  const tracks = Object.entries(wanted.tracks).map(([kind, stream]) => new Track(kind, stream, wanted));

  const estimated = tracks.reduce((sum, t) => sum + (t.stream.bandwidth * wanted.duration) / 8, 0);
  const { quota = Infinity, usage = 0 } = await navigator.storage.estimate();
  if (quota - usage < estimated * 2) throw new UserError('errSpace');

  const meter = new Meter(tracks);
  try {
    meter.start();
    await Promise.all(tracks.map((track) => track.open(folder)));
    await Promise.all(tracks.map((track) => track.download()));
  } finally {
    meter.stop();
    for (const track of tracks) track.close();
  }

  postMessage({ type: 'progress', phase: 'combining' });
  const lossless = job.kind === 'audio' && wanted.got.hires;
  const size = await combine(folder, tracks.map((t) => t.kind), wanted.duration, lossless);
  for (const { kind } of tracks) await folder.removeEntry(kind).catch(() => {});
  return { size, got: wanted.got };
}

/** Looks up fresh addresses for the streams this job needs. */
async function resolve(job) {
  const play = await getPlay(job);
  if (job.duration > 30 && play.duration < job.duration * 0.9) {
    throw new UserError('errPreview');
  }
  const tracks = {};
  if (job.kind !== 'audio') {
    // The quality may have become unavailable since the job was added, for example after signing out.
    const stream = play.video.find((s) => s.id === job.quality) ?? play.video.find((s) => s.id < job.quality) ?? play.video[0];
    if (!stream) throw new UserError('errNoPicture');
    tracks.video = stream;
  }
  const hires = Boolean(job.hires && play.hires);
  if (hires) tracks.audio = play.hires;
  else if (play.audio) tracks.audio = play.audio;
  else if (job.kind === 'audio') throw new UserError('errNoSound');

  let renewing;
  let renewals = 0;
  return {
    duration: play.duration,
    tracks,
    bestRate: 0, // The fastest single connection so far, shared by both tracks.
    got: { quality: tracks.video?.id ?? 0, fps: tracks.video?.fps ?? 0, hires },
    /** Addresses expire after about two hours. Both tracks share one renewal. */
    renew() {
      renewing ??= (async () => {
        if (++renewals > 3) throw new UserError('errRefused');
        await sleep(1000 * renewals);
        const next = await getPlay(job);
        for (const kind of Object.keys(tracks)) {
          const pool = kind === 'audio' ? [next.audio, next.hires] : next.video;
          const same = pool.find((s) => s && s.id === tracks[kind].id && s.codecs === tracks[kind].codecs);
          if (!same) throw new UserError('errChanged');
          tracks[kind].urls = same.urls;
        }
      })().finally(() => {
        renewing = undefined;
      });
      return renewing;
    },
  };
}

class Track {
  received = 0;
  total = 0;
  lastPieces = false;

  constructor(kind, stream, wanted) {
    Object.assign(this, { kind, stream, wanted });
    this.stopper = new AbortController();
  }

  async open(folder) {
    const file = await folder.getFileHandle(this.kind, { create: true });
    this.handle = await file.createSyncAccessHandle();
    this.handle.truncate(0);
    await this.race().catch(() => this.range(0, PROBE - 1));
  }

  /** Bilibili's servers differ a lot in speed, so the first bytes go to whichever answers fastest. */
  async race() {
    const cancel = new AbortController();
    const signal = AbortSignal.any([cancel.signal, this.stopper.signal, AbortSignal.timeout(STALL_MS)]);
    const run = async (url) => {
      const response = await fetch(url, { headers: { Range: `bytes=0-${PROBE - 1}` }, credentials: 'omit', cache: 'no-store', signal });
      const total = Number(response.headers.get('Content-Range')?.split('/')[1]);
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (response.status !== 206 || bytes.length !== Math.min(PROBE, total)) throw new Error(`HTTP ${response.status}`);
      return { url, total, bytes };
    };
    const winner = await Promise.any(this.stream.urls.map(run));
    cancel.abort();
    this.total = winner.total;
    this.handle.write(winner.bytes, { at: 0 });
    this.received = winner.bytes.length;
    this.stream.urls = [winner.url, ...this.stream.urls.filter((url) => url !== winner.url)];
  }

  async download() {
    const queue = planRanges(this.total, CHUNK, PROBE);
    // All servers work at once and take the next piece when they are ready, so faster ones do more.
    const lane = async (_, index) => {
      let server = index;
      for (let next = queue.shift(); next; next = queue.shift()) server = await this.range(...next, server);
      this.lastPieces = true;
    };
    const lanes = PARALLEL[this.kind] * Math.min(SERVERS, this.stream.urls.length);
    try {
      await Promise.all(Array.from({ length: lanes }, lane));
    } catch (error) {
      this.stopper.abort();
      throw error;
    }
    this.handle.flush();
    if (this.handle.getSize() !== this.total) throw new UserError('errIncomplete');
  }

  /**
   * Fetches one range, switching servers and waiting out short network drops.
   * Returns the server that worked, so the caller stays with it.
   */
  async range(start, end, server = 0) {
    let refusals = 0;
    for (let attempt = 0; ; attempt++) {
      const urls = this.stream.urls;
      let got = 0;
      try {
        const mayGiveUp = urls.length > 1 && attempt < 2;
        await this.fetchInto(urls[server % urls.length], start, end, mayGiveUp, (n) => {
          got += n;
          this.received += n;
        });
        return server;
      } catch (error) {
        this.received -= got;
        server++;
        if (this.stopper.signal.aborted || error instanceof UserError || error.name === 'QuotaExceededError') throw error;
        if (error.refused && ++refusals >= urls.length) {
          refusals = 0;
          await this.wanted.renew();
          continue;
        }
        if (!navigator.onLine) {
          await untilOnline();
          attempt = -1;
          continue;
        }
        if (error.slow) continue;
        if (attempt >= ATTEMPTS) throw new UserError('errUnstable');
        await sleep(Math.min(8000, 400 * 2 ** attempt));
      }
    }
  }

  async fetchInto(url, start, end, mayGiveUp, onBytes) {
    const giveUp = new AbortController();
    const asked = performance.now();
    let began = 0;
    let heard = asked;
    let at = start;
    let slow = false;
    const watch = setInterval(() => {
      const now = performance.now();
      if (mayGiveUp) {
        // Near the end the other connections are idle, so there is less reason to wait for a slow one.
        const tolerated = this.wanted.bestRate / (this.lastPieces ? 3 : 8);
        const took = now - began;
        slow = began ? took > PATIENCE_MS && (at - start) / took < tolerated : now - asked > ANSWER_MS;
      }
      if (slow || now - heard > STALL_MS) giveUp.abort();
    }, 250);
    try {
      const response = await fetch(url, {
        headers: { Range: `bytes=${start}-${end}` },
        credentials: 'omit',
        cache: 'no-store',
        signal: AbortSignal.any([giveUp.signal, this.stopper.signal]),
      });
      began = heard = performance.now();
      if (response.status !== 206) {
        response.body?.cancel().catch(() => {});
        throw Object.assign(new Error(`HTTP ${response.status}`), { refused: [401, 403, 404, 410].includes(response.status) });
      }
      const total = Number(response.headers.get('Content-Range')?.split('/')[1]);
      if (!this.total) {
        if (!(total > 0)) throw new Error('No size in Content-Range');
        this.total = total;
      } else if (total !== this.total) {
        throw new Error('This server has a different file');
      }
      const last = Math.min(end, this.total - 1);
      for await (const bytes of response.body) {
        heard = performance.now();
        if (at + bytes.length > last + 1) throw new Error('Server sent too much');
        this.handle.write(bytes, { at });
        at += bytes.length;
        onBytes(bytes.length);
      }
      if (at !== last + 1) throw new Error('Connection closed early');
      if (at - start > CHUNK / 2) {
        this.wanted.bestRate = Math.max(this.wanted.bestRate, (at - start) / (performance.now() - began + 1));
      }
    } catch (error) {
      if (slow) throw Object.assign(new Error('This server is slow'), { slow: true });
      throw error;
    } finally {
      clearInterval(watch);
    }
  }

  close() {
    this.stopper.abort();
    this.handle?.close();
    this.handle = undefined;
  }
}

/** Checks by itself, because the browser's "online" event does not always arrive. */
async function untilOnline() {
  postMessage({ type: 'progress', phase: 'offline' });
  while (!navigator.onLine) await sleep(1000);
}

/** Reports progress twice a second, with speed averaged over the last few seconds. */
class Meter {
  samples = [];

  constructor(tracks) {
    this.tracks = tracks;
  }

  start() {
    this.report();
    this.timer = setInterval(() => this.report(), 500);
  }

  stop() {
    clearInterval(this.timer);
  }

  report() {
    if (!navigator.onLine) return;
    const received = this.tracks.reduce((sum, t) => sum + t.received, 0);
    const total = this.tracks.every((t) => t.total) ? this.tracks.reduce((sum, t) => sum + t.total, 0) : 0;
    this.samples.push([performance.now(), received]);
    if (this.samples.length > 9) this.samples.shift();
    const [[t0, b0], [t1, b1]] = [this.samples[0], this.samples.at(-1)];
    const speed = t1 > t0 ? Math.max(0, (b1 - b0) / ((t1 - t0) / 1000)) : 0;
    postMessage({ type: 'progress', phase: 'downloading', received, total, speed });
  }
}

/** Copies the downloaded tracks into one MP4 without re-encoding. */
async function combine(folder, kinds, duration, lossless) {
  const result = await folder.getFileHandle('result', { create: true });
  const handle = await result.createSyncAccessHandle();
  const inputs = [];
  try {
    handle.truncate(0);
    const output = new Output({
      format: lossless ? new FlacOutputFormat() : new Mp4OutputFormat({ fastStart: false }),
      target: new StreamTarget(
        new WritableStream({ write: ({ data, position }) => void handle.write(data, { at: position }) }),
        { chunked: true, chunkSize: WRITE_CHUNK },
      ),
    });

    const lanes = [];
    for (const kind of kinds) {
      const file = await (await folder.getFileHandle(kind)).getFile();
      const input = new Input({ source: new BlobSource(file), formats: [MP4] });
      inputs.push(input);
      const track = kind === 'video' ? await input.getPrimaryVideoTrack() : await input.getPrimaryAudioTrack();
      const config = await track?.getDecoderConfig();
      const codec = await track?.getCodec?.() ?? track?.codec;
      if (!config || !codec) throw new UserError('errFormat');
      const source = kind === 'video' ? new EncodedVideoPacketSource(codec) : new EncodedAudioPacketSource(codec);
      if (kind === 'video') output.addVideoTrack(source);
      else output.addAudioTrack(source);
      lanes.push({ track, config, source, end: 0 });
    }

    await output.start();
    for (const lane of lanes) {
      lane.meta = { decoderConfig: lane.config };
      lane.packets = new EncodedPacketSink(lane.track).packets();
      lane.next = (await lane.packets.next()).value;
    }
    // Feed both tracks in step. If one ran ahead, the output would hold its packets in memory.
    for (;;) {
      const lane = lanes.filter((l) => l.next).sort((x, y) => x.next.timestamp - y.next.timestamp)[0];
      if (!lane) break;
      await lane.source.add(lane.next, lane.meta);
      lane.meta = undefined;
      lane.end = Math.max(lane.end, lane.next.timestamp + lane.next.duration);
      lane.next = (await lane.packets.next()).value;
      if (!lane.next) lane.source.close();
    }
    await output.finalize();

    if (lanes.some((lane) => lane.end < duration - Math.max(3, duration * 0.02))) {
      throw new UserError('errIncomplete');
    }
    handle.flush();
    return handle.getSize();
  } finally {
    handle.close();
    for (const input of inputs) input.dispose?.();
  }
}
