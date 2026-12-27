# UNTESTED: Docker was not available where this was written.
FROM node:24-bookworm-slim AS web-build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY next.config.ts tsconfig.json next-env.d.ts ./
COPY app ./app
RUN npx next build && npm prune --omit=dev

FROM node:24-bookworm-slim AS web
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
COPY --from=web-build /app ./
USER node
CMD ["npx", "next", "start", "-p", "3000"]

FROM node:24-bookworm-slim AS worker
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg ca-certificates curl && rm -rf /var/lib/apt/lists/*
# Rebuild with --no-cache (or change YTDLP_REFRESH) to pick up a new yt-dlp.
ARG YTDLP_REFRESH=1
RUN cd /tmp \
  && curl -fsSLO https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp_linux \
  && curl -fsSLO https://github.com/yt-dlp/yt-dlp/releases/latest/download/SHA2-256SUMS \
  && grep ' yt-dlp_linux$' SHA2-256SUMS | sha256sum -c - \
  && install -m 755 yt-dlp_linux /usr/local/bin/yt-dlp && rm yt-dlp_linux SHA2-256SUMS
WORKDIR /app
COPY package.json ./
COPY worker ./worker
USER node
ENV HOST=0.0.0.0 TRUST_PROXY=1
CMD ["node", "worker/server.ts"]
