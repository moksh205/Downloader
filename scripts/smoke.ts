// Downloads one real link of each type through a running worker.
// Usage: node scripts/smoke.ts [http://127.0.0.1:4000]
const base = process.argv[2] ?? 'http://127.0.0.1:4000';
const cases: [string, string, number, 'mp4' | 'mp3' | 'jpg'][] = [
  ['YouTube video', 'https://www.youtube.com/watch?v=jNQXAC9IVRw', 0, 'mp4'],
  ['YouTube MP3', 'https://youtu.be/jNQXAC9IVRw', 0, 'mp3'],
  ['YouTube Short', 'https://www.youtube.com/shorts/tPEE9ZwTmy0', 0, 'mp4'],
  ['Instagram reel', 'https://www.instagram.com/reel/Chunk8-jurw/', 0, 'mp4'],
  ['Instagram MP3', 'https://www.instagram.com/p/BA-pQFBG8HZ/', 0, 'mp3'],
  ['Instagram photo', 'https://www.instagram.com/p/BqvsDleB3lV/', 0, 'jpg'],
  ['Instagram photo set', 'https://www.instagram.com/p/BoHk1haB5tM/', 2, 'jpg'],
  ['Instagram video set', 'https://www.instagram.com/p/BQ0eAlwhDrw/', 1, 'mp4'],
];

async function api(path: string, data?: object) {
  const res = await fetch(base + path, data && { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) });
  const json: any = await res.json();
  if (!res.ok) throw new Error(json.error);
  return json;
}

let failed = 0;
for (const [name, url, item, format] of cases) {
  try {
    const info = await api('/api/inspect', { url });
    const { job } = await api('/api/jobs', { id: info.id, item, format });
    let state;
    do {
      await new Promise((r) => setTimeout(r, 1000));
      state = await api(`/api/jobs/${job}`);
    } while (state.status === 'queued' || state.status === 'working');
    if (state.status !== 'done') throw new Error(state.error);
    const file = await fetch(`${base}/api/jobs/${job}/file`);
    const bytes = (await file.arrayBuffer()).byteLength;
    if (!file.ok || !bytes) throw new Error('empty file');
    console.log(`PASS ${name}: ${info.items.length} item(s), ${bytes} bytes`);
  } catch (e) {
    failed++;
    console.log(`FAIL ${name}: ${(e as Error).message}`);
  }
}
process.exit(failed ? 1 : 0);

export {};
