import { randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, rm, stat, writeFile } from 'node:fs/promises';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { config } from './config.ts';
import { isAllowedImageUrl, parseLink } from './url.ts';
import { download, inspect, UserError, type Format, type Info } from './ytdlp.ts';

type Job = {
  status: 'queued' | 'working' | 'done' | 'error';
  progress: number;
  error?: string;
  file?: string;
  name?: string;
};

const infos = new Map<string, Info>();
const jobs = new Map<string, Job>();
const queue: (() => Promise<void>)[] = [];
let running = 0;
let inspecting = 0;

function pump() {
  while (running < config.concurrency && queue.length) {
    running++;
    queue.shift()!().finally(() => { running--; pump(); });
  }
}

const hits = new Map<string, { count: number; reset: number }>();
function limited(req: IncomingMessage): boolean {
  // Only trust the forwarded address when our own reverse proxy sets it.
  const forwarded = config.trustProxy ? String(req.headers['x-forwarded-for'] ?? '').split(',').at(-1)?.trim() : '';
  const ip = forwarded || req.socket.remoteAddress || '?';
  const now = Date.now();
  let entry = hits.get(ip);
  if (!entry || entry.reset < now) {
    if (hits.size > 10_000) hits.clear();
    hits.set(ip, (entry = { count: 0, reset: now + 10 * 60_000 }));
  }
  return ++entry.count > config.rateLimit;
}

function send(res: ServerResponse, status: number, body: object) {
  res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
  res.end(JSON.stringify(body));
}

async function body(req: IncomingMessage): Promise<any> {
  if (!req.headers['content-type']?.startsWith('application/json')) throw new UserError('Bad request.');
  let text = '';
  for await (const chunk of req) {
    text += chunk;
    if (text.length > 2000) throw new UserError('Bad request.');
  }
  try {
    return JSON.parse(text) ?? {};
  } catch {
    throw new UserError('Bad request.');
  }
}

export function fileName(title: string, ext: string): string {
  const clean = title.replace(/[\x00-\x1f<>:"/\\|?*]+/g, ' ').replace(/\s+/g, ' ').trim();
  return `${Array.from(clean).slice(0, 80).join('') || 'download'}.${ext}`;
}

function attachment(name: string): string {
  const ascii = name.replace(/[^\x20-\x7e]|"/g, '_');
  const encoded = encodeURIComponent(name.toWellFormed()).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16)}`);
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encoded}`;
}

async function fetchImage(url: string): Promise<Buffer> {
  if (!isAllowedImageUrl(url)) throw new UserError('Image is not available.');
  const res = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(20_000) });
  if (!res.ok || !res.headers.get('content-type')?.startsWith('image/')) throw new UserError('Image is not available.');
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of res.body!) {
    size += chunk.length;
    if (size > 20 * 1024 * 1024) throw new UserError('Image is too large.');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

function createJob(info: Info, index: number, format: Format | 'jpg', height: number): string {
  const id = randomUUID();
  const job: Job = { status: 'queued', progress: 0 };
  const dir = path.join(config.workDir, id);
  jobs.set(id, job);
  queue.push(async () => {
    job.status = 'working';
    try {
      await mkdir(dir, { recursive: true });
      if (format === 'jpg') {
        job.file = path.join(dir, 'file.jpg');
        await writeFile(job.file, await fetchImage(info.items[index].thumbnail!));
      } else {
        job.file = await download(info, index, format, height, dir, (p) => { job.progress = Math.round(p); });
      }
      const suffix = info.items.length > 1 ? ` ${index + 1}` : '';
      job.name = fileName(Array.from(info.title).slice(0, 70).join('') + suffix, format);
      job.status = 'done';
      job.progress = 100;
    } catch (e) {
      if (!(e instanceof UserError)) console.error(e);
      job.status = 'error';
      job.error = e instanceof UserError ? e.message : 'Something went wrong.';
      await rm(dir, { recursive: true, force: true }).catch(() => {});
    }
    setTimeout(() => {
      jobs.delete(id);
      rm(dir, { recursive: true, force: true }).catch(() => {});
    }, config.ttlMs).unref();
  });
  pump();
  return id;
}

async function handle(req: IncomingMessage, res: ServerResponse) {
  const parts = new URL(req.url!, 'http://x').pathname.split('/').filter(Boolean);
  const [root, what, id, extra] = parts;
  if (root !== 'api') return send(res, 404, { error: 'Not found.' });

  if (req.method === 'GET' && what === 'health') return send(res, 200, { ok: true, running, queued: queue.length });

  if (req.method === 'POST' && what === 'inspect') {
    if (limited(req)) return send(res, 429, { error: 'Too many requests. Wait a few minutes.' });
    const link = parseLink((await body(req)).url);
    if (!link) throw new UserError('Paste a YouTube video, Short, or Instagram post or Reel link.');
    if (config.disabledSites.includes(link.site)) return send(res, 503, { error: 'This site is switched off for now.' });
    if (inspecting >= config.concurrency * 2) return send(res, 503, { error: 'Server is busy. Try again shortly.' });
    inspecting++;
    try {
      const info = await inspect(link);
      const infoId = randomUUID();
      infos.set(infoId, info);
      setTimeout(() => infos.delete(infoId), config.ttlMs).unref();
      return send(res, 200, {
        id: infoId,
        title: info.title,
        items: info.items.map((i) => ({ type: i.type, duration: i.duration, hasThumbnail: !!i.thumbnail })),
      });
    } finally {
      inspecting--;
    }
  }

  if (req.method === 'GET' && what === 'thumb') {
    const url = infos.get(id)?.items[Number(extra)]?.thumbnail;
    if (!url) return send(res, 404, { error: 'Not found.' });
    const image = await fetchImage(url);
    res.writeHead(200, { 'content-type': 'image/jpeg', 'cache-control': 'private, max-age=600', 'x-content-type-options': 'nosniff' });
    return res.end(image);
  }

  if (req.method === 'POST' && what === 'jobs') {
    if (limited(req)) return send(res, 429, { error: 'Too many requests. Wait a few minutes.' });
    const input = await body(req);
    const info = infos.get(input.id);
    if (!info) throw new UserError('This preview expired. Paste the link again.');
    const item = info.items[input.item];
    const formats = item?.type === 'image' ? ['jpg'] : ['mp4', 'mp3'];
    if (!item || !formats.includes(input.format)) throw new UserError('Bad request.');
    if (config.disabledSites.includes(info.link.site)) return send(res, 503, { error: 'This site is switched off for now.' });
    if (queue.length >= config.maxQueue) return send(res, 503, { error: 'Server is busy. Try again shortly.' });
    const height = [480, 720, 1080].includes(input.height) ? input.height : 720;
    return send(res, 202, { job: createJob(info, input.item, input.format, height) });
  }

  if (req.method === 'GET' && what === 'jobs') {
    const job = jobs.get(id);
    if (!job) return send(res, 404, { error: 'This download expired. Start again.' });
    if (!extra) return send(res, 200, { status: job.status, progress: job.progress, error: job.error });
    if (extra !== 'file' || job.status !== 'done') return send(res, 404, { error: 'Not ready.' });
    const { size } = await stat(job.file!);
    res.writeHead(200, {
      'content-type': 'application/octet-stream',
      'content-length': size,
      'content-disposition': attachment(job.name!),
      'x-content-type-options': 'nosniff',
    });
    return pipeline(createReadStream(job.file!), res).catch(() => {});
  }

  send(res, 404, { error: 'Not found.' });
}

export const server = createServer((req, res) => {
  handle(req, res).catch((e) => {
    if (!(e instanceof UserError)) console.error(e);
    if (res.headersSent) return res.destroy();
    send(res, e instanceof UserError ? 400 : 500, { error: e instanceof UserError ? e.message : 'Something went wrong.' });
  });
});
