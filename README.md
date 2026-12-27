# LinkSave (placeholder name)

Paste a public YouTube or Instagram link, download MP4, MP3 or the photo.

## Run on this PC
Open two terminals in this folder:

    npm run worker
    npm run web

Then open http://localhost:3000

`bin/` holds yt-dlp.exe, ffmpeg.exe and ffprobe.exe (not in git).
Update yt-dlp when downloads start failing: `bin\yt-dlp.exe -U`

## Check
- `npm test`: link and file-name safety tests
- `npm run smoke`: real downloads of each type (worker must be running). One run uses 16 of the 30 requests allowed per 10 minutes, so a second run right away can fail.

## Deploy (not tested yet)
1. On a Linux server with Docker: `DOMAIN=your.domain docker compose up -d --build`
2. Run `docker compose exec worker node -e "fetch('http://127.0.0.1:4000/api/health').then(r=>r.text()).then(console.log)"`
3. From your PC: `npm run smoke -- https://your.domain`. All lines must say PASS.

## Settings (worker environment)
`MAX_SECONDS` 1200, `MAX_MB` 300, `CONCURRENCY` 2, `TTL_MINUTES` 10,
`RATE_LIMIT` 30 per 10 min, `DISABLED_SITES` e.g. `youtube`

## Before launch
- Run the server test above. YouTube often blocks server IPs.
- Set a real takedown email in `app/terms/page.tsx`.
- Add monitoring: run the smoke test daily and alert on FAIL.
