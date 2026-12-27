'use client';
import { FormEvent, useState } from 'react';

type Item = { type: 'video' | 'image'; duration?: number; hasThumbnail: boolean };
type Info = { id: string; title: string; items: Item[] };

async function api(path: string, data?: object) {
  const res = await fetch(path, data && { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json) throw new Error(json?.error ?? 'Server is not reachable. Try again.');
  return json;
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s) % 60).padStart(2, '0')}`;

export default function Page() {
  const [url, setUrl] = useState('');
  const [info, setInfo] = useState<Info>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setInfo(undefined);
    try {
      setInfo(await api('/api/inspect', { url }));
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(false);
  }

  return (
    <>
      <h1>LinkSave</h1>
      <p className="lead">Paste a YouTube or Instagram link. Get MP4, MP3 or the photo.</p>
      <form onSubmit={submit}>
        <input aria-label="Link" placeholder="Paste link here" value={url} onChange={(e) => setUrl(e.target.value)} required inputMode="url" autoComplete="off" />
        <button disabled={busy}>{busy ? 'Checking…' : 'Get'}</button>
      </form>
      {error && <p className="error" role="alert">{error}</p>}
      {info && (
        <section>
          <h2>{info.title}</h2>
          <div className="grid">
            {info.items.map((item, i) => <Card key={`${info.id}-${i}`} id={info.id} index={i} item={item} />)}
          </div>
        </section>
      )}
    </>
  );
}

function Card({ id, index, item }: { id: string; index: number; item: Item }) {
  const [height, setHeight] = useState(720);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');

  async function get(format: 'mp4' | 'mp3' | 'jpg') {
    setError('');
    setStatus('Waiting…');
    try {
      const { job } = await api('/api/jobs', { id, item: index, format, height });
      for (;;) {
        const state = await api(`/api/jobs/${job}`);
        if (state.status === 'error') throw new Error(state.error);
        if (state.status === 'done') break;
        setStatus(state.status === 'queued' ? 'Waiting…' : `Preparing… ${state.progress}%`);
        await new Promise((r) => setTimeout(r, 1000));
      }
      window.location.assign(`/api/jobs/${job}/file`);
    } catch (e) {
      setError((e as Error).message);
    }
    setStatus('');
  }

  return (
    <article>
      {item.hasThumbnail && <img src={`/api/thumb/${id}/${index}`} alt={`Preview ${index + 1}`} />}
      <p className="meta">{item.type === 'image' ? 'Photo' : item.duration ? `Video · ${clock(item.duration)}` : 'Video'}</p>
      <div className="actions">
        {item.type === 'image' ? (
          <button disabled={!!status} onClick={() => get('jpg')}>Download photo</button>
        ) : (
          <>
            <select aria-label="Quality" value={height} onChange={(e) => setHeight(Number(e.target.value))}>
              <option value={1080}>1080p</option>
              <option value={720}>720p</option>
              <option value={480}>480p</option>
            </select>
            <button disabled={!!status} onClick={() => get('mp4')}>MP4</button>
            <button disabled={!!status} onClick={() => get('mp3')}>MP3</button>
          </>
        )}
      </div>
      <p className="meta" role="status">{status}</p>
      {error && <p className="error" role="alert">{error}</p>}
    </article>
  );
}
