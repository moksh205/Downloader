import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const num = (name: string, fallback: number) => Number(process.env[name]) || fallback;
const root = path.resolve(import.meta.dirname, '..');
const exe = process.platform === 'win32' ? '.exe' : '';
const local = (name: string) => path.join(root, 'bin', name + exe);

export const config = {
  port: num('PORT', 4000),
  host: process.env.HOST || '127.0.0.1',
  ytdlp: process.env.YTDLP || (existsSync(local('yt-dlp')) ? local('yt-dlp') : 'yt-dlp'),
  // Folder holding ffmpeg; empty means "use the one on PATH".
  ffmpegDir: process.env.FFMPEG_DIR || (existsSync(local('ffmpeg')) ? path.join(root, 'bin') : ''),
  workDir: process.env.WORK_DIR || path.join(tmpdir(), 'downloader-jobs'),
  maxSeconds: num('MAX_SECONDS', 20 * 60),
  maxBytes: num('MAX_MB', 300) * 1024 * 1024,
  timeoutMs: num('TIMEOUT_SECONDS', 300) * 1000,
  concurrency: num('CONCURRENCY', 2),
  maxQueue: num('MAX_QUEUE', 20),
  ttlMs: num('TTL_MINUTES', 10) * 60_000,
  rateLimit: num('RATE_LIMIT', 30), // requests per IP per 10 minutes
  trustProxy: process.env.TRUST_PROXY === '1',
  disabledSites: (process.env.DISABLED_SITES || '').split(',').map((s) => s.trim()).filter(Boolean),
};
