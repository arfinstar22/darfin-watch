# 🎬 DarfinWatch — Watch Party P2P

Nonton bareng teman via P2P. Host capture screen player film, broadcast ke max 10 peers via WebRTC. Zero upload, zero server storage.

## Quick Start

```bash
cd darfinwatch
npm install
npm run dev
```

Buka `http://localhost:3000`, buat room, share link.

## Architecture

```
┌─────────────────────────────────────────────────┐
│                    BROWSER                       │
│                                                  │
│  ┌──────────┐    WebRTC (P2P)    ┌──────────┐   │
│  │   HOST   │◄──────────────────►│   PEER   │   │
│  │          │    DataChannel      │          │   │
│  │ getDisplay│   (chat, sync,     │  video   │   │
│  │  Media   │    reactions)       │  player  │   │
│  └────┬─────┘                    └────┬─────┘   │
│       │                               │          │
│       │  WebSocket (signaling only)   │          │
│       └───────────┬───────────────────┘          │
└───────────────────┼──────────────────────────────┘
                    │
        ┌───────────▼───────────────┐
        │  Cloudflare Worker +      │
        │  Durable Object           │
        │  (SDP/ICE relay only)     │
        └───────────────────────────┘
```

## Tech Stack

| Layer | Tech | Purpose |
|-------|------|---------|
| Frontend | Next.js + React | UI framework |
| Styling | Tailwind CSS | Utility-first CSS |
| Font | Inter | Clean, readable |
| P2P Media | WebRTC + getDisplayMedia | Screen capture & broadcast |
| P2P Data | RTCDataChannel | Chat, sync, reactions |
| Signaling | Cloudflare Workers + Durable Objects | WebSocket relay for SDP/ICE |
| Sound | Web Audio API | Soundboard effects (no files) |
| Deploy | Cloudflare Pages | Static hosting |

## Features

### Core
- **Room + Link Unik** — 8-char unique room ID, share via link
- **Password Protection** — Optional room password
- **Waiting Room** — Host approves peers before they join
- **Screen Capture** — Host captures player area via `getDisplayMedia`
- **WebRTC Broadcast** — P2P streaming to all peers (star topology)
- **Play/Pause/Seek Sync** — Host controls playback for everyone
- **Live Chat** — Via DataChannel, zero latency
- **Live Reactions** — Floating emoji animations
- **Host Controls** — Kick, mute, transfer host

### Fun
- **Soundboard** — 12 Indonesian reaction sounds via Web Audio API ("Anjir!", "Wkwkwk", "NGAKAK", etc.)
- **Achievement Badges** — 10 badges: Paling Banyak Ketawa, Spoiler Alert, Silent Watcher, Night Owl, etc.
- **Mode Bioskop** — Dim lights overlay, popcorn cursor
- **Intermission** — Break screen with popcorn animation
- **Vibe Check** — Real-time mood voting (🔥/😴/😱/😂/🥰/😤)
- **Scene Rating** — Rate scenes 1-5 stars, see live average
- **Spin the Wheel** — Random challenges for peers
- **Spoiler Shield** — Tap to reveal tagged messages
- **Pin Messages** — Host can pin important messages
- **6 Room Themes** — Default, Cinema, Retro VHS, Neon City, Cozy Night, Deep Space
- **Session Stats** — Track messages, reactions, ratings

## Project Structure

```
darfinwatch/
├── src/
│   ├── app/
│   │   ├── globals.css          # Design system (purple-cyan dark theme)
│   │   ├── layout.tsx           # Root layout + SEO
│   │   ├── page.tsx             # Landing page
│   │   └── room/[id]/page.tsx   # Watch party room
│   ├── hooks/
│   │   └── useRoom.ts           # Room state management
│   └── lib/
│       ├── types.ts             # Types, constants, achievements
│       ├── utils.ts             # Utilities, soundboard via Web Audio
│       ├── webrtc.ts            # WebRTC connection manager
│       └── signaling.ts         # Signaling client (WebSocket + demo mode)
└── worker/
    ├── wrangler.toml            # Cloudflare Worker config
    └── src/
        ├── index.ts             # Worker entry (routing)
        └── room-durable-object.ts # Room state + WebSocket relay
```

## Deploy to Cloudflare

### Frontend (Cloudflare Pages)

```bash
cd darfinwatch
npm run build
# Deploy `out/` to Cloudflare Pages
```

### Signaling Server (Cloudflare Workers)

```bash
cd worker
npm install
npx wrangler deploy
```

> **Note:** Durable Objects require Workers Paid plan ($5/month). Everything else is free tier.

### Demo Mode (Local Testing)

The app includes a `DemoSignalingClient` using `BroadcastChannel` API.
Open multiple tabs on `http://localhost:3000/room/test123` to test P2P locally without any backend.

## Legal

See the Legal Disclaimer & DMCA Policy on the landing page.
DarfinWatch does not store, upload, distribute, or host any content.
All streaming is peer-to-peer using WebRTC (DTLS-SRTP encrypted).

## License

MIT
