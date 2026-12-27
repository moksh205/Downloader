import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'LinkSave: paste a link, download it',
  description: 'Download public YouTube videos, Shorts and Instagram posts and Reels.',
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="top">
          <nav className="wrap">
            <a className="logo" href="/"><span aria-hidden="true">↓</span> LinkSave</a>
            <a href="/#how">How it works</a>
            <a href="/#faq">FAQ</a>
          </nav>
        </header>
        <main>{children}</main>
        <footer>
          <div className="wrap">
            <p>Download only what you own or have permission to save. Not connected to YouTube or Instagram.</p>
            <a href="/terms">Terms and takedown</a>
          </div>
        </footer>
      </body>
    </html>
  );
}
