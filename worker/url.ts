export type Site = 'youtube' | 'instagram';
export type Link = { site: Site; url: string };

/**
 * Accepts only known link shapes and rebuilds the URL from the ID,
 * so nothing else the user typed ever reaches the downloader.
 */
export function parseLink(input: unknown): Link | null {
  if (typeof input !== 'string' || input.length > 500) return null;
  let u: URL;
  try {
    const text = input.trim();
    u = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
  } catch {
    return null;
  }
  if ((u.protocol !== 'https:' && u.protocol !== 'http:') || u.port || u.username || u.password) return null;

  const host = u.hostname.toLowerCase().replace(/^(www|m)\./, '');
  const parts = u.pathname.split('/').filter(Boolean);
  const videoId = /^[A-Za-z0-9_-]{11}$/;

  if (host === 'youtu.be' || host === 'youtube.com' || host === 'music.youtube.com') {
    let id: string | null | undefined;
    if (host === 'youtu.be') id = parts[0];
    else if (parts[0] === 'watch') id = u.searchParams.get('v');
    else if (parts[0] === 'shorts') id = parts[1];
    return id && videoId.test(id) ? { site: 'youtube', url: `https://www.youtube.com/watch?v=${id}` } : null;
  }

  if (host === 'instagram.com') {
    // Also covers /<username>/reel/<code>/
    const at = parts.findIndex((p) => ['p', 'reel', 'reels', 'tv'].includes(p));
    const code = at >= 0 && at <= 1 ? parts[at + 1] : undefined;
    return code && /^[A-Za-z0-9_-]{5,40}$/.test(code)
      ? { site: 'instagram', url: `https://www.instagram.com/p/${code}/` }
      : null;
  }
  return null;
}

const imageHosts = ['fbcdn.net', 'cdninstagram.com', 'ytimg.com'];

export function isAllowedImageUrl(value: string): boolean {
  try {
    const u = new URL(value);
    return u.protocol === 'https:' && imageHosts.some((h) => u.hostname === h || u.hostname.endsWith(`.${h}`));
  } catch {
    return false;
  }
}
