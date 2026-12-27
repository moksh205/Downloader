export const metadata = { title: 'Terms and takedown: LinkSave' };

// Replace before launch.
const CONTACT = 'takedown@example.com';

export default function Terms() {
  return (
    <div className="wrap prose">
      <h1>Terms and takedown</h1>
      <h2>Use</h2>
      <p>Only download content you own, or have permission to save. You are responsible for how you use it.</p>
      <p>Private and login-only posts are not supported.</p>
      <h2>What we keep</h2>
      <p>Files are made on request and deleted after a few minutes. We do not keep a library of content.</p>
      <h2>Takedown</h2>
      <p>If you own content and want it blocked, email <a href={`mailto:${CONTACT}`}>{CONTACT}</a> with the link.</p>
      <p>This service is not connected to YouTube or Instagram.</p>
      <p><a href="/">← Back</a></p>
    </div>
  );
}
