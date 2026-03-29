# Architecture

## System Overview

```
┌─────────────────────────────────────────────────────────────┐
│                     CLIENT (Browser / Expo)                  │
│                                                              │
│  ┌──────────┐  ┌──────────┐  ┌───────────┐  ┌───────────┐  │
│  │  Image    │  │  Audio   │  │  Audio    │  │  Video    │  │
│  │  Picker   │  │  Picker  │  │  Converter│  │  Player   │  │
│  └────┬─────┘  └────┬─────┘  └─────┬─────┘  └─────▲─────┘  │
│       │              │              │              │         │
│       └──────┬───────┴──────────────┘              │         │
│              ▼                                     │         │
│       ┌──────────────┐                             │         │
│       │   src/api.ts  │─────── fetch ──────────────┘         │
│       │  (API Client) │                                      │
│       └──────┬────────┘                                      │
└──────────────┼───────────────────────────────────────────────┘
               │ HTTPS (no API keys on client)
               ▼
┌──────────────────────────────────────────────────────────────┐
│                VERCEL SERVERLESS FUNCTIONS                     │
│                                                               │
│  ┌──────────────┐  ┌──────────────┐  ┌────────────────────┐  │
│  │ /api/        │  │ /api/        │  │ /api/generate      │  │
│  │ upload-url   │  │ upload-file  │  │ (maxDuration: 300s)│  │
│  │              │  │              │  │                     │  │
│  │ Gets pre-    │  │ Proxies PUT  │  │ Sends generation   │  │
│  │ signed URL   │  │ to GCS with  │  │ request, streams   │  │
│  │ from LTX     │  │ Content-Type │  │ MP4 binary back    │  │
│  └──────┬───────┘  └──────┬───────┘  └──────┬─────────────┘  │
│         │                 │                  │                │
│         │    LTX_API_KEY (env var, server-side only)          │
└─────────┼─────────────────┼──────────────────┼───────────────┘
          │                 │                  │
          ▼                 ▼                  ▼
┌─────────────────┐  ┌────────────┐  ┌─────────────────────┐
│  LTX Video API  │  │  Google    │  │  LTX Video API      │
│  POST /v1/upload│  │  Cloud     │  │  POST /v1/           │
│                 │  │  Storage   │  │  audio-to-video      │
│  Returns:       │  │            │  │                      │
│  - upload_url   │  │  Stores    │  │  Input:              │
│  - storage_uri  │  │  image &   │  │  - image_uri (GCS)   │
│  - headers      │  │  audio     │  │  - audio_uri (GCS)   │
│                 │  │  files     │  │  - prompt             │
└─────────────────┘  └────────────┘  │  - model: ltx-2-3-pro│
                                     │                      │
                                     │  Output:             │
                                     │  - MP4 binary stream │
                                     │    (1080x1920, 25fps)│
                                     └──────────────────────┘
```

## Data Flow

### 1. File Upload Flow
```
User selects photo/audio
       │
       ▼
Client reads file as Uint8Array
       │
       ▼
POST /api/upload-url ──► LTX /v1/upload ──► Returns {upload_url, storage_uri}
       │
       ▼
POST /api/upload-file ──► PUT upload_url (GCS) with Content-Type header
       │
       ▼
Returns storage_uri (e.g., "ltxv://uploads/uuid")
```

### 2. Generation Flow
```
Client sends {image_uri, audio_uri}
       │
       ▼
POST /api/generate ──► LTX /v1/audio-to-video
       │                    │
       │                    ▼
       │              LTX AI Pipeline:
       │              - Face detection
       │              - Audio analysis
       │              - Lip sync mapping
       │              - Motion synthesis
       │              - Video rendering
       │                    │ (~60-180 seconds)
       │                    ▼
       │              MP4 binary response
       │
       ▼
Serverless function streams MP4 back to client
       │
       ▼
Client creates Blob URL (web) or writes to cache (native)
       │
       ▼
Video player renders result
```

### 3. Audio Conversion Flow (when needed)
```
User picks unsupported format (e.g., WAV/PCM)
       │
       ▼
Web Audio API: decodeAudioData()
       │
       ▼
OfflineAudioContext: render PCM samples
       │
       ▼
MediaRecorder: encode as WebM/Opus
       │
       ▼
Blob URL passed to upload flow
```

## Key Design Decisions

### API Key Security
The LTX API key is **never sent to the client**. All API calls are proxied through Vercel serverless functions that inject the key server-side from `process.env.LTX_API_KEY`. This prevents key exposure in browser DevTools, network logs, or client bundles.

### Why Serverless Proxy Instead of Direct API Calls?
1. **Security**: API key stays server-side
2. **CORS**: LTX API and GCS don't set CORS headers — browsers block direct calls
3. **Content-Type injection**: GCS pre-signed uploads require correct MIME type headers that the client may not know

### Why Expo + React Native Web?
- **Cross-platform**: Same codebase runs on iOS, Android, and web
- **Native capabilities**: Camera access, file system, sharing APIs on mobile
- **Web deployment**: Static export to Vercel with zero server runtime for the frontend

### Audio Codec Handling
LTX accepts: `aac, mp3, vorbis, opus, flac`. Common formats like WAV (PCM) are rejected. Rather than failing, the app converts unsupported codecs client-side using the Web Audio API → MediaRecorder pipeline, producing WebM/Opus output that LTX accepts.

### 5-Minute Function Timeout
The `/api/generate` endpoint has `maxDuration: 300` (5 minutes) because LTX video generation can take 1–3 minutes. Vercel's default 10s timeout would cause failures.

## Scalability Considerations

| Concern | Approach |
|---------|----------|
| Concurrent users | Vercel auto-scales serverless functions per-request |
| Large files | 50MB body limit on upload-file; GCS handles storage |
| Long generation times | 300s timeout; client polls via long HTTP response |
| Cost at scale | ~$0.10–0.50 per video (LTX API); Vercel functions are per-invocation |
| Global latency | Vercel Edge network serves static assets; API functions run in iad1 |
