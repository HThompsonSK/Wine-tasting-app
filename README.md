# Maddie's 30th — Wine Tasting Party App

Mobile web app for a blind wine tasting on **8 August**. Harry runs the night from `/host`; each team scores on one phone via a QR join link.

## Quick start (local)

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

- **Host:** [/host](http://localhost:3000/host) — password defaults to `maddie30` (set `HOST_PASSWORD` in `.env.local`)
- **Teams:** Host → Team QRs → scan / open the link on a phone

**Phone QR testing on the same Wi‑Fi:** `localhost` only works on your computer. Restart `npm run dev` (it listens on all interfaces), then either open the host UI as `http://YOUR-LAN-IP:3000` (e.g. `ipconfig getifaddr en0` → `http://192.168.1.81:3000/host/teams`) or paste that base URL into the QR override on the Team QRs page. Party night should use the Vercel URL instead.

With no Supabase env vars (or `USE_MEMORY_STORE=1`), data lives in the Node process memory. Restarting the server clears it. That is fine for rehearsal; use Supabase for the real party.

## Party night checklist (8 Aug)

1. Deploy to Vercel and set env vars (below)
2. Run the SQL in [`supabase/migrations/001_init.sql`](supabase/migrations/001_init.sql), then [`002_round_settings.sql`](supabase/migrations/002_round_settings.sql), in your Supabase project
3. Set `USE_MEMORY_STORE=0` (or omit it) and fill Supabase keys
4. Log into `/host`, add guests, assign teams
5. Print or display the five Team QR codes
6. Smoke-test check-in + one voting round on venue Wi‑Fi
7. Run the awards ceremony from `/host/awards` (full-screen, click to reveal)

## Environment

Copy `.env.example` to `.env.local`:

| Variable | Purpose |
|---|---|
| `HOST_PASSWORD` | Host login |
| `HOST_SECRET` | Cookie signing salt |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Anon key (reads / realtime) |
| `SUPABASE_SERVICE_ROLE_KEY` | Server writes (keep private) |
| `USE_MEMORY_STORE` | `1` = local memory, `0` = force Supabase |

## Vercel deploy

1. Push this repo to GitHub
2. Import in Vercel → Framework: Next.js
3. Add the env vars above
4. Deploy, then open `https://your-app.vercel.app/host`

## Tests

```bash
npm test          # unit tests (round + timer rules)
npm run typecheck
```

## Rounds & timer

Set on the host dashboard (**Rounds & timer**) before play starts: number of tasting rounds, minutes per round, an optional cocktail round (length + position), and what happens at zero (wait for the host, or auto-start the next round after a 10-second "Time's up" screen). Tap **Start** on the host screen, or the chime button on a team phone, so the browser allows the time's-up sound.

## Game flow

1. **Setup** — guests + hidden team assignments  
2. **Check-in** — price → random bottle # (1–100) → bag  
3. **Briefing** — reveal teams; leads scan QR and choose a team name  
4. **Play** — tasting rounds 1–3 (10 min), cocktail break (15 min), then rounds 4–5 (10 min); teams score bottles on the team phone  
5. **Ceremony** — cheapest, lowest-rated, losing team, winning team, top-rated  

Team score = sum of scores for bottles **brought by** that team’s members.
