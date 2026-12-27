import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileName } from '../worker/app.ts';
import { explain } from '../worker/ytdlp.ts';
import { isAllowedImageUrl, parseLink } from '../worker/url.ts';

test('accepts supported links and rebuilds them', () => {
  const yt = 'https://www.youtube.com/watch?v=jNQXAC9IVRw';
  for (const url of [yt, 'youtu.be/jNQXAC9IVRw?si=abc', 'https://m.youtube.com/shorts/jNQXAC9IVRw', `${yt}&list=PL123`])
    assert.equal(parseLink(url)?.url, yt, url);
  for (const url of ['https://instagram.com/reel/Chunk8-jurw/?igsh=1', 'https://www.instagram.com/someone/p/Chunk8-jurw/'])
    assert.equal(parseLink(url)?.url, 'https://www.instagram.com/p/Chunk8-jurw/', url);
});

test('rejects everything else', () => {
  for (const url of [
    '', 42, 'hello', 'file:///etc/passwd', 'http://127.0.0.1/', 'http://localhost:4000/api/health',
    'https://youtube.com.evil.com/watch?v=jNQXAC9IVRw', 'https://evil.com/?u=youtube.com/watch?v=jNQXAC9IVRw',
    'https://user@youtube.com/watch?v=jNQXAC9IVRw', 'https://youtube.com:8080/watch?v=jNQXAC9IVRw',
    'https://youtube.com/playlist?list=PL123', 'https://youtube.com/watch?v=--exec',
    'https://instagram.com/someone', 'https://open.spotify.com/track/abc',
  ]) assert.equal(parseLink(url), null, String(url));
});

test('image proxy only fetches from known CDNs', () => {
  assert.ok(isAllowedImageUrl('https://i.ytimg.com/vi/x/hq.jpg'));
  assert.ok(!isAllowedImageUrl('https://fbcdn.net.evil.com/a.jpg'));
  assert.ok(!isAllowedImageUrl('http://i.ytimg.com/a.jpg'));
});

test('file names are safe', () => {
  assert.equal(fileName('../a/b:c*? 🎉', 'mp4'), '.. a b c 🎉.mp4');
  assert.equal(fileName('///', 'mp3'), 'download.mp3');
});

test('error messages match the real problem', () => {
  assert.match(explain('ERROR: Unable to download webpage: timed out'), /Could not download/);
  assert.match(explain('ERROR: Unable to download webpage: HTTP Error 404'), /not found/);
  assert.match(explain('ERROR: Private video. Sign in'), /private/);
});
