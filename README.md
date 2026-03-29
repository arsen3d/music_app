# LipSync Studio — AI-Powered Music Video Generation for Media Production

**Live Demo:** https://musicapp-zeta-eight.vercel.app

> Generate broadcast-ready lip-synced music videos from a single photo and audio track in under 3 minutes. Built with [LTX Video API](https://docs.ltx.video) on Vercel serverless infrastructure.

## Problem

Music video production costs $5K–$50K+ per project and takes days to weeks of coordination between talent, studios, and post-production teams. Promotional content for artists, social media campaigns, and localized versions of existing videos all require expensive re-shoots or manual VFX work costing $75–$150/hour in editor time.

## Solution

LipSync Studio reduces music video ideation and prototyping from **days to minutes**. Upload a portrait photo and an audio file, and the system generates a lip-synced video with natural facial movements — ready for social distribution, pitch decks, or rapid iteration.

## Setup Instructions (< 5 minutes)

### Prerequisites
- Node.js 18+
- Vercel CLI (`npm i -g vercel`)
- LTX Video API key from [console.ltx.video](https://console.ltx.video)

### Deploy from Clone

```bash
# 1. Clone and install
git clone <repo-url>
cd music_app
npm install

# 2. Set your LTX API key
echo "LTX_API_KEY=your_key_here" > .env.local

# 3. Run locally
vercel dev

# 4. Deploy to production
npm run deploy
```

The app will be live at your Vercel URL in ~30 seconds.

### Environment Variables

| Variable | Where | Description |
|----------|-------|-------------|
| `LTX_API_KEY` | Server-side only (Vercel env) | LTX Video API key — never exposed to client |

## Tech Stack

| Component | Technology |
|-----------|------------|
| Frontend | React Native Web (Expo SDK 54) |
| Backend | Vercel Serverless Functions (Node.js) |
| Video AI | LTX Video API (ltx-2-3-pro model) |
| Audio Processing | Web Audio API + MediaRecorder (client-side codec conversion) |
| Deployment | Vercel (static + serverless) |

## Features

- **Photo Input**: Pick from gallery or take a selfie (cropped to 9:16 portrait)
- **Audio Input**: Supports MP3, M4A/AAC, OGG, FLAC, OPUS, WebM — auto-converts unsupported codecs (WAV/PCM → Opus)
- **AI Generation**: LTX `audio-to-video` endpoint with `ltx-2-3-pro` model produces natural lip sync, expressive facial movement, and subtle head motion
- **Secure Architecture**: API key lives server-side only; all LTX calls proxied through Vercel functions
- **Cross-Platform**: Runs on iOS Safari, Android Chrome, desktop browsers, and as a native Expo app
- **Share**: Download or share generated videos directly from the app

## API Architecture

All LTX API calls are proxied through three serverless functions:

| Endpoint | Purpose |
|----------|---------|
| `POST /api/upload-url` | Gets pre-signed GCS upload URL from LTX |
| `POST /api/upload-file` | Proxies binary file upload to GCS (avoids CORS, hides credentials) |
| `POST /api/generate` | Sends audio-to-video generation request, streams MP4 back (5 min timeout) |

## Performance

| Metric | Value |
|--------|-------|
| Upload latency | 2–5s (depends on file size) |
| Video generation | 60–180s (LTX API processing) |
| End-to-end | < 3 minutes from input to playable video |
| Supported audio length | 2–20 seconds |
| Output resolution | 1080×1920 (portrait) |

## License

MIT
