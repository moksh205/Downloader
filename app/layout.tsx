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
        <main>{children}</main>
        <footer>
          Download only what you own or have permission to save. <a href="/terms">Terms and takedown</a>
        </footer>
      </body>
    </html>
  );
}
