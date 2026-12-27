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

const steps = [
  ['Copy the link', 'Open the video, Reel or post, tap Share, then Copy link.'],
  ['Paste it here', 'Put the link in the box and press Download.'],
  ['Save the file', 'Choose MP4, MP3 or photo. It saves to your device.'],
];

const features = [
  ['🎬', 'Videos and Shorts', 'Save YouTube videos and Shorts as MP4, up to 1080p when available.'],
  ['📸', 'Reels and posts', 'Instagram Reels, photos and multi-photo posts.'],
  ['🎵', 'MP3 audio', 'Take just the sound from a video that has it.'],
  ['📱', 'Works on phones', 'Nothing to install. Use it in your browser.'],
  ['🔓', 'No account', 'No sign-up and no password needed.'],
  ['🧹', 'Files are deleted', 'Downloads are removed from the server after a few minutes.'],
];

const faq = [
  ['Which links work?', 'Public YouTube videos and Shorts, and public Instagram posts and Reels.'],
  ['Why does my link fail?', 'The post may be private, deleted, age-limited or need a login. Some public Instagram posts also refuse to load without one.'],
  ['Can I download Spotify songs?', 'No. Spotify and Apple Music are protected, so only audio from YouTube and Instagram links works.'],
  ['Is there a limit?', 'Yes. Very long videos, very large files and too many requests in a short time are refused.'],
  ['Am I allowed to download this?', 'Only save content you own or have permission to use.'],
];

export default function Page() {
  const [url, setUrl] = useState('');
  const [info, setInfo] = useState<Info>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function paste() {
    try {
      setUrl((await navigator.clipboard.readText()).trim());
      setError('');
    } catch {
      setError('Your browser blocked pasting. Long-press or press Ctrl+V in the box.');
    }
  }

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
      <section className="hero">
        <div className="wrap">
          <h1>YouTube and Instagram downloader</h1>
          <p className="lead">Paste a link. Get the video, the sound or the photo.</p>
          <form onSubmit={submit}>
            <div className="field">
              <input aria-label="Link" placeholder="Paste link here" value={url} onChange={(e) => setUrl(e.target.value)} required inputMode="url" autoComplete="off" />
              <button type="button" className="ghost" onClick={paste}>Paste</button>
            </div>
            <button className="go" disabled={busy}>{busy ? <><span className="spin" aria-hidden="true" /> Checking…</> : 'Download'}</button>
          </form>
          <ul className="chips" aria-label="Supported">
            {['YouTube video', 'Shorts', 'Reels', 'Photos', 'MP3'].map((c) => <li key={c}>{c}</li>)}
          </ul>
        </div>
      </section>

      <div className="wrap">
        {error && <p className="error box" role="alert">{error}</p>}
        {info && (
          <section className="result">
            <h2 className="title">{info.title}{info.title.length >= 200 ? "…" : ""}</h2>
            <div className="grid">
              {info.items.map((item, i) => <Card key={`${info.id}-${i}`} id={info.id} index={i} item={item} />)}
            </div>
          </section>
        )}

        <section id="how">
          <h2>How it works</h2>
          <ol className="grid">
            {steps.map(([name, text], i) => (
              <li className="panel" key={name}><span className="num">{i + 1}</span><h3>{name}</h3><p>{text}</p></li>
            ))}
          </ol>
        </section>

        <section>
          <h2>What you can do</h2>
          <ul className="grid">
            {features.map(([icon, name, text]) => (
              <li className="panel" key={name}><span className="icon" aria-hidden="true">{icon}</span><h3>{name}</h3><p>{text}</p></li>
            ))}
          </ul>
        </section>

        <section id="faq">
          <h2>Questions</h2>
          {faq.map(([q, answer]) => (
            <details className="panel" key={q}><summary>{q}</summary><p>{answer}</p></details>
          ))}
        </section>
      </div>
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
