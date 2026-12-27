import type { NextConfig } from 'next';

const worker = process.env.WORKER_URL || 'http://127.0.0.1:4000';

const config: NextConfig = {
  // Local use. In production the reverse proxy sends /api straight to the worker.
  rewrites: async () => [{ source: '/api/:path*', destination: `${worker}/api/:path*` }],
  experimental: { proxyTimeout: 330_000 },
  poweredByHeader: false,
};

export default config;
