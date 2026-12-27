import { spawn } from 'node:child_process';
import { readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { config } from './config.ts';
import type { Link } from './url.ts';

export class UserError extends Error {}
const NO_SOUND = 'This video has no sound, so there is no MP3.';

export type Item = { type: 'video' | 'image'; thumbnail?: string; duration?: number };
export type Info = { link: Link; title: string; items: Item[] };
export type Format = 'mp4' | 'mp3';

const baseArgs = () => [
  '--ignore-config',
  '--no-cache-dir',
  '--encoding', 'utf-8',
  '--use-extractors', 'youtube,instagram',
  '--js-runtimes', `node:${process.execPath}`,
  '--socket-timeout', '20',
  ...(config.ffmpegDir ? ['--ffmpeg-location', config.ffmpegDir] : []),
];

function killTree(pid: number) {
  if (process.platform === 'win32') spawn('taskkill', ['/pid', String(pid), '/T', '/F']);
  else {
    try { process.kill(-pid, 'SIGKILL'); } catch { /* already gone */ }
  }
}

function run(args: string[], onLine?: (line: string) => void): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(config.ytdlp, args, { detached: process.platform !== 'win32', windowsHide: true });
    let out = '';
    let err = '';
    let pending = '';
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; killTree(child.pid!); }, config.timeoutMs);

    child.stdout.setEncoding('utf8').on('data', (chunk: string) => {
      if (!onLine) {
        out += chunk;
        if (out.length > 20_000_000) killTree(child.pid!);
        return;
      }
      const lines = (pending + chunk).split('\n');
      pending = lines.pop()!;
      lines.forEach(onLine);
    });
    child.stderr.setEncoding('utf8').on('data', (chunk: string) => { err = (err + chunk).slice(-4000); });
    child.on('error', (e) => { clearTimeout(timer); reject(e); });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (timedOut) reject(new UserError('This took too long. Please try again.'));
      else if (code === 0) resolve(out);
      else {
        console.error(err.trim());
        // For MP3, "no matching format" means there is no audio track.
        const noAudio = args.includes('-x') && /Requested format is not available/i.test(err);
        reject(new UserError(noAudio ? NO_SOUND : explain(err)));
      }
    });
  });
}

export function explain(stderr: string): string {
  if (/confirm you.re not a bot|HTTP Error 429|rate.limit/i.test(stderr)) return 'The site is blocking our server right now. Please try later.';
  if (/empty media response/i.test(stderr)) return 'Instagram did not return this post. It may be deleted, private or login-only.';
  if (/HTTP Error 404|video unavailable|has been removed|does not exist/i.test(stderr)) return 'This post was not found. It may be deleted.';
  if (/private|log ?in|sign in|cookies|members.only|confirm your age|age.restricted/i.test(stderr)) return 'This post is private, age-limited or needs a login, so it cannot be downloaded.';
  if (/audio codec|does not contain any stream/i.test(stderr)) return NO_SOUND;
  return 'Could not download this link.';
}

export async function inspect(link: Link): Promise<Info> {
  // Instagram photos have no video formats; without this flag yt-dlp rejects them.
  const photoFlag = link.site === 'instagram' ? ['--ignore-no-formats-error'] : ['--no-playlist'];
  const data = JSON.parse(await run([...baseArgs(), ...photoFlag, '-J', '--', link.url]));
  const entries: any[] = data.entries ?? [data];
  const items = entries.map((e): Item => ({
    type: e.formats?.length ? 'video' : 'image',
    // Instagram's last thumbnail is the full photo. YouTube's last one can be a dead guess.
    thumbnail: link.site === 'instagram' ? (e.thumbnails?.at(-1)?.url ?? e.thumbnail) : e.thumbnail,
    duration: e.duration ?? undefined,
  }));
  if (entries.some((e) => e.is_live)) throw new UserError('Live streams cannot be downloaded.');
  if (!items.length || items.some((i) => i.type === 'image' && !i.thumbnail)) throw new UserError('Nothing downloadable was found.');
  if (items.some((i) => (i.duration ?? 0) > config.maxSeconds))
    throw new UserError(`Videos longer than ${Math.round(config.maxSeconds / 60)} minutes are not supported.`);
  const title = String((link.site === 'youtube' ? data.title : data.description || data.title) || 'download');
  return { link, title: title.slice(0, 200), items };
}

export async function download(info: Info, index: number, format: Format, height: number, dir: string, onProgress: (p: number) => void): Promise<string> {
  const args = [
    ...baseArgs(),
    '--newline', '--progress',
    '--progress-template', 'download:PROGRESS %(progress._percent_str)s',
    '--max-filesize', String(config.maxBytes),
    '-P', dir,
    '-o', 'file.%(ext)s',
    ...(info.items.length > 1 ? ['--playlist-items', String(index + 1)] : ['--no-playlist']),
    ...(format === 'mp3'
      ? ['-f', 'ba/b', '-x', '--audio-format', 'mp3', '--audio-quality', '0']
      : ['-S', `vcodec:h264,res:${height},acodec:aac`, '--merge-output-format', 'mp4', '--remux-video', 'mp4']),
    '--', info.link.url,
  ];
  await run(args, (line) => {
    const match = /PROGRESS\s+([\d.]+)%/.exec(line);
    if (match) onProgress(Number(match[1]));
  });
  const file = path.join(dir, `file.${format}`);
  const size = await stat(file).then((s) => s.size, () => 0);
  if (!size || size > config.maxBytes) {
    console.error('no usable output', await readdir(dir).catch(() => []));
    throw new UserError(`Could not create the file. It may be over the ${config.maxBytes / 1024 / 1024} MB limit.`);
  }
  return file;
}
