// A hidden page that keeps the worker alive, so downloads carry on when the video tab is closed.
import { extension } from './lib/text.js';

const TYPES = { mp4: 'video/mp4', m4a: 'audio/x-m4a', flac: 'audio/flac' };
const workers = new Map();
const urls = new Map();
const tell = (message) => chrome.runtime.sendMessage({ to: 'background', ...message }).catch(() => {});

const ready = clear();

async function clear() {
  const root = await navigator.storage.getDirectory();
  for await (const name of root.keys()) await root.removeEntry(name, { recursive: true }).catch(() => {});
}

async function remove(id) {
  const root = await navigator.storage.getDirectory();
  // Windows can hold on to a file for a moment after the worker stops.
  for (let i = 0; i < 10; i++) {
    try {
      return await root.removeEntry(id, { recursive: true });
    } catch (error) {
      if (error.name === 'NotFoundError') return;
      await new Promise((resolve) => setTimeout(resolve, 300));
    }
  }
}

function stop(id) {
  workers.get(id)?.terminate();
  workers.delete(id);
  if (urls.has(id)) URL.revokeObjectURL(urls.get(id));
  urls.delete(id);
  return remove(id);
}

async function run(job) {
  await ready;
  await stop(job.id);
  const worker = new Worker('worker.js', { type: 'module' });
  workers.set(job.id, worker);
  const fail = (error) => {
    stop(job.id);
    tell({ type: 'failed', id: job.id, error });
  };
  worker.onerror = () => fail({ key: 'errCrash' });
  worker.onmessage = async ({ data }) => {
    if (workers.get(job.id) !== worker) return;
    if (data.type === 'failed') return fail(data.error);
    if (data.type !== 'ready') return tell({ ...data, id: job.id });
    worker.terminate();
    workers.delete(job.id);
    try {
      const root = await navigator.storage.getDirectory();
      const folder = await root.getDirectoryHandle(job.id);
      const file = await (await folder.getFileHandle('result')).getFile();
      const url = URL.createObjectURL(new Blob([file], { type: TYPES[extension({ ...job, got: data.got })] }));
      urls.set(job.id, url);
      tell({ type: 'ready', id: job.id, url, size: data.size, got: data.got });
    } catch {
      fail({ key: 'errSave' });
    }
  };
  worker.postMessage(job);
}

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (message.to !== 'offscreen') return;
  if (message.type === 'run') run(message.job);
  if (message.type === 'stop') {
    stop(message.id).then(() => reply(true));
    return true;
  }
  reply(true);
});
