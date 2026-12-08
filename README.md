# IntraTunnel — Thapar PYQ Portal (Next.js + Express)

A clean **client + server** web platform for searching and downloading Thapar Institute previous year question papers (`http://172.31.19.78/qpapers`), designed for hosting **Next.js on Vercel** and running the **Express proxy locally on campus LAN via Cloudflare Tunnel**.

## Architecture

```text
Browser (Vercel Next.js UI)
   │
   │  POST /api/papers { subjectCode }
   │  GET  /api/download?id=...
   ▼
Cloudflare Tunnel (cloudflared)
   │  Sets CF-Connecting-IP / X-Forwarded-For
   ▼
Express Server (Campus LAN Machine)
   ├─ ReDoS & regex-injection validation
   ├─ POST http://172.31.19.78/qpapers/view1.php (ccode=...)
   ├─ Parses HTML table <a> tags & download IDs via Cheerio
   ├─ Logs { ip, resourceId, subjectCode, timestamp } -> server/data/download-logs.json
   └─ Streams http://172.31.19.78/qpapers/download.php?id=...
```

## Security Highlights

- **ReDoS & Regex Attack Prevention**:
  - `subjectCode` is checked for `string` type, control chars, and max length (`24`) **before** any regex runs.
  - Only linear-time `O(n)` flat anchored regexes (`^[A-Z0-9]{2,15}$` for subject codes, `^[A-Za-z0-9_=-]+$` for `download.php?id=...`) are used — no nested quantifiers and **zero** `new RegExp(userInput)` calls.
- **SSRF & Header Injection Prevention**:
  - Upstream host is fixed via `UPSTREAM_BASE_URL`; only validated `id` tokens are forwarded as query parameters.
  - Downloaded filenames are sanitized before setting `Content-Disposition`.
- **IP + Resource Audit Logging**:
  - Every download records the visitor IP (`CF-Connecting-IP`, `X-Real-IP`, `X-Forwarded-For`, or socket IP) and resource details in `server/data/download-logs.json` using a serialized async write queue + atomic file rename.

## Project Structure

- `server/` — Express API, HTML table parser (`cheerio`), ReDoS-safe validators, and atomic JSON download logger
- `client/` — Next.js 15 App Router + TypeScript + Tailwind CSS UI styled after `hack.tslasconnect.com`

## Local Development

1. **Install dependencies**:
   ```bash
   npm run install:all
   ```

2. **Configure environment files**:
   - Copy `server/.env.example` to `server/.env`
     - On campus LAN: keep `USE_MOCK_UPSTREAM=false`
     - Off campus (UI preview/testing): set `USE_MOCK_UPSTREAM=true`
   - Copy `client/.env.example` to `client/.env.local` (`NEXT_PUBLIC_API_URL=http://localhost:4000`)

3. **Run Express server & Next.js client**:
   ```bash
   npm run dev:server
   npm run dev:client
   ```

4. **Run server tests**:
   ```bash
   npm run test:server
   ```

## Deployment (Cloudflare Tunnel + Vercel)

1. **Campus Machine (Express + Cloudflare Tunnel)**:
   - Run Express (`npm run start:server`) on port `4000` with:
     - `USE_MOCK_UPSTREAM=false`
     - `TRUST_PROXY=true`
     - `ALLOWED_ORIGINS=https://your-vercel-domain.vercel.app`
   - Expose port `4000` via Cloudflare Tunnel:
     ```bash
     cloudflared tunnel --url http://localhost:4000
     ```
     (or configure a named tunnel pointing to `http://localhost:4000`).

2. **Vercel (Next.js Frontend)**:
   - Import the repo in Vercel and set **Root Directory** to `client`.
   - Set environment variable `NEXT_PUBLIC_API_URL` to your Cloudflare Tunnel HTTPS URL (e.g. `https://pyq-api.yourdomain.com`).
