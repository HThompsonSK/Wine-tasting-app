# Blind Wine Tasting — From party app to public game

Status: **planning only — no code changes yet.**
Written 14 Dec 2026, based on the code as it stands (Next.js 16, Supabase, Vercel).

---

## 1. Where the app is today

It worked for one party, but it was built for **one event, one host, one night**. To go public, these are the main gaps.

| # | Problem | Where | Why it matters publicly |
|---|---|---|---|
| A | **Only one game exists.** `ensureSupabaseEvent()` always picks the oldest event; everything else hangs off it. | `src/lib/party.ts` | Two groups playing at once would share (and wreck) the same game. |
| B | **One shared host password** (`maddie30` default), and the login cookie is just `host:secret:password` in plain text. | `src/lib/auth.ts`, `src/middleware.ts` | No user accounts; anyone who knows the password is the host of the only game. |
| C | **`/api/party` leaks everything to anyone**: every team's `join_token`, who brought which bottle, and the prices. | `src/app/api/party/route.ts` | Players can cheat (it's meant to be *blind*), and anyone can vote as any team. |
| D | **Database lets the public anon key write to every table** (`for all using (true)` policies). | `supabase/migrations/001_init.sql` | Anyone with the anon key (it ships to the browser) can edit or delete any data. |
| E | **Votes are loaded for all events**, not filtered by event. | `getSnapshot()` | Gets slower and leaks data as games pile up. |
| F | **Everyone polls the full snapshot every 1.5 s.** | `src/lib/use-party.ts` | Fine for 6 phones, expensive at 1,000. Realtime is set up in SQL but unused. |
| G | **Party-specific content is hard-coded**: "Maddie's 30th", 5 teams, 6 rounds, £15 cap, £/pence only, award names. | `src/lib/constants.ts` | Every host needs their own setup. Some award names won't pass app-store or brand review. |
| H | **Memory-store fallback** duplicates all the logic (`memory-store.ts`, 314 lines). | `src/lib/` | Double the places for bugs. Replace with local Supabase. |
| I | `middleware.ts` is deprecated in Next 16 (now `proxy.ts`). | `src/middleware.ts` | Housekeeping. |
| J | **No tests, no git history** for the party build (all uncommitted). | repo | Risky to refactor without them. |

**Bugs from the party night:** list them in §8 so each one gets a reproduce → fix → test step.

---

## 2. Decisions you need to make first

These shape everything else, so settle them before writing code.

1. **Who is the host?** Recommended: anyone can sign up (email magic link or Google) and create games. Players **never** need an account; they join with a code or QR.
2. **Web app or app-store app?** Recommended: **web app first** (a PWA that can be added to the home screen). Store apps add review, age-rating and fee hassle; do them later if it takes off.
3. **Same room only, or remote play too?** Today it assumes everyone is in one room with physical bottles. Remote (each household brings its own) changes check-in and scoring. Recommended: same room for v1.
4. **Free, or paid?** This decides hosting tier (§6) and whether you need payments (Stripe) and business admin.
5. **Name and brand.** Needed for the domain, the app title, and to replace "Maddie's 30th".
6. **How much hosts can customise:** number of teams, rounds and timers, price cap and currency, award categories and points. Recommended: sensible defaults plus an "advanced" panel.

---

## 3. Target architecture

```
 Phones / laptops (browser, PWA)
        │  HTTPS
        ▼
 Vercel — Next.js 16 app
   • Pages: marketing, host dashboard, player screens, big-screen view
   • Route handlers / server actions: ALL writes go through here
   • proxy.ts: protects /host routes
        │  service-role key (server only)
        ▼
 Supabase
   • Postgres: multi-game schema with row-level security (RLS)
   • Auth: host accounts (magic link / Google)
   • Realtime: push game changes to phones (replaces polling)
```

Principles:
- **Every row belongs to a game** (`game_id`), and every query filters by it.
- **The server decides what each person can see.** Players get a *player view* (no owners, no prices, no other teams' tokens). Hosts get the full view of *their* games only. Owners and prices are revealed only in the ceremony phase.
- **Browsers never write to the database directly.** Writes go through server code that checks who you are. RLS is a second lock, not the only one.
- **Game rules are pure functions** (`scoring.ts` style) with unit tests, separate from storage.

---

## 4. Data model (v2)

```
profiles        id (= auth user), display_name, created_at
games           id, host_id → profiles, name, join_code (e.g. "WINE-4KQ"),
                phase, current_round, timer_ends_at, timer_remaining_ms,
                settings jsonb (teams, rounds, price cap, currency, awards),
                created_at, ended_at
teams           id, game_id, name, sort_order, join_token, claimed_by, claimed_at
players/guests  id, game_id, name, team_id
bottles         id, game_id, guest_id, number, price_minor (pence/cents)
votes           id, game_id, team_id, bottle_id, category   (unique team+bottle+category)
award_defs      (optional) id, game_id, key, label, points, tone   — if hosts can customise
```

Changes from today: `events` becomes `games` with `host_id`, `join_code` and `settings`; `game_id` is added to `votes`; `price_pence` becomes `price_minor` plus a currency. RLS: hosts can read and write rows where `games.host_id = auth.uid()`; no public write policies; players' reads go through the server's player view.

---

## 5. Project skeleton (folder structure)

```
src/
  app/
    (marketing)/            page.tsx            landing, how to play, pricing
    (auth)/login/           page.tsx            host sign-in (magic link)
    host/                                       signed-in host area
      page.tsx                                  "My games" list + Create game
      new/page.tsx                              create wizard (settings)
      [gameId]/
        layout.tsx                              loads game, checks ownership
        page.tsx                                game dashboard / phase control
        guests/ check-in/ teams/ briefing/ play/ scores/ awards/
        screen/page.tsx                         big-screen TV/projector view
    join/page.tsx                               enter a join code
    play/[joinToken]/page.tsx                   team phone (today's team/[token])
    api/
      games/route.ts                            create / list (host)
      games/[gameId]/…                          host actions (phase, guests, bottles)
      play/[joinToken]/route.ts                 player actions (claim, rename, vote)
  proxy.ts                                      (was middleware.ts)
  components/
    ui/                                         buttons, cards, timer, QR
    host/  player/  screen/
  lib/
    game/                                       PURE rules, no DB — unit tested
      rules.ts  scoring.ts  awards.ts  phases.ts  defaults.ts  types.ts
    db/                                         Supabase access only
      server.ts  browser.ts  games.ts  teams.ts  bottles.ts  votes.ts
    auth/                                       session helpers, requireHost(gameId)
    views/                                      hostView(), playerView(), screenView()
    realtime/use-game.ts                        subscribe instead of polling
supabase/
  migrations/  002_multi_game.sql …
  seed.sql                                      demo game for local dev
tests/
  unit/        scoring, awards, phases
  e2e/         Playwright: host creates game → 2 teams join → vote → ceremony
docs/
  PLAN.md  (this file)
```

Most of today's screens move across almost unchanged. The big work is in `lib/` (multi-game, views, auth) and the database.

---

## 6. Hosting it as an online game: what you need

### Accounts and services
| Need | Use | Notes |
|---|---|---|
| Code hosting | **GitHub** (private repo) | Vercel deploys on every push; pull requests get preview URLs. |
| App hosting | **Vercel** (already linked) | **Hobby is for non-commercial use only.** If you charge money or run ads, you need **Pro** (about $20/month per member; check current pricing). |
| Database, auth, realtime | **Supabase** | Free tier **pauses projects after about a week without activity** and caps realtime connections. Use Pro (about $25/month) once real people rely on it. Run **two projects: staging and production**. |
| Domain | Any registrar (Cloudflare, Namecheap) | About £10–15/year. Point it at Vercel. |
| Email (magic links) | Supabase's built-in email is rate-limited. Add **Resend** or **Postmark** SMTP. | Needs DNS records (SPF/DKIM) on your domain. |
| Error monitoring | **Sentry** (free tier) | So you hear about bugs before players tell you. |
| Analytics | **Vercel Analytics** or Plausible | Privacy-friendly; avoids needing a cookie banner. |
| Payments (only if paid) | **Stripe** | Checkout plus webhooks to unlock features. |

### Environments
- **Local:** `supabase start` (local Postgres in Docker) plus `next dev`, so you can delete the memory store.
- **Preview/staging:** every pull request gets a Vercel preview linked to the staging Supabase project.
- **Production:** the `main` branch goes to your domain, linked to the production Supabase project.
- Secrets live only in Vercel env vars. The service-role key is never `NEXT_PUBLIC_`.

### Security checklist before launch
- [ ] Real host accounts; remove `HOST_PASSWORD`
- [ ] RLS: drop every `using (true)` write policy
- [ ] Player API returns the player view only (no owners, prices or tokens)
- [ ] Join tokens/codes are long enough to resist guessing; rate-limit join and vote endpoints
- [ ] Check input lengths and types on every route (e.g. with `zod`)
- [ ] Profanity filter or host-approval for team names, since names appear on a shared screen

### Legal and trust (UK)
- **Alcohol:** an **18+ confirmation** for hosts, a responsible-drinking line (e.g. a link to Drinkaware), and no awards that encourage getting drunk fast. Make "Best to get drunk fast" and "tac yak" opt-in "house rules", or remove them from the defaults.
- **Privacy (UK GDPR):** a privacy policy page, collect as little as possible (player first names only), a delete-my-data option for hosts, and auto-delete games after N days.
- **Terms of use** page.
- If you take payments: register as a sole trader or Ltd, and handle VAT once you reach the threshold.

### Scale reality check
A game is about 5–30 phones. Even 100 games running at once is small for Vercel and Supabase, **once polling is replaced by Realtime** and each request reads one game only.

---

## 7. Roadmap (phased)

**Phase 0: Safety net (1–2 sessions)**
- Commit today's code as the "party v1" baseline and push to GitHub
- Add Vitest; write tests for `scoring.ts` and `computeAwards` as they are now
- Reproduce and fix the party-night bugs (§8), each with a test, starting with the **timer bug**
- Configurable rounds and cocktail break (§9)

**Phase 1: Foundations (the big one)**
- Set up local Supabase and delete `memory-store.ts`
- Migration `002`: `games`, `host_id`, `game_id` everywhere, strict RLS
- Supabase Auth for hosts; `requireHost(gameId)`; rename `middleware.ts` to `proxy.ts`
- Server-side views (host, player, screen); lock down `/api/party`
- Move routes under `/host/[gameId]` and `/play/[joinToken]`

**Phase 2: Make it a product**
- Create-game wizard with settings (teams, rounds, timers, price cap, currency, awards)
- Join by short code as well as QR
- Realtime subscriptions replace polling
- Big-screen view for a TV
- Landing page, how-to-play, privacy and terms pages, 18+ gate

**Phase 3: Launch**
- Staging and production environments, custom domain, Sentry, analytics
- Playwright end-to-end test running in CI on each pull request
- Soft launch with friends' parties, then collect feedback

**Phase 4: Later**
- PWA polish (installable, offline-tolerant voting)
- Payments / premium features
- Remote play mode
- App-store wrappers

---

## 8. Party-night bugs (fill in)

| # | What happened | Screen / step | Phones/browsers | Severity |
|---|---|---|---|---|
| 1 | Timer ran down but nothing happened; the round kept going | Play (host + team phones) | All | **High**. Fixed on branch `rounds-and-timer` |
| 2 | | | | |

For each bug, write a failing test first, then fix it, in Phase 0, before the big refactor.

### Bug 1: Timer "never went off" (fixed)

**Root cause:** the app has no concept of a round *ending*. The timer is display-only:
- `RoundTimer` / `useCountdown` (`src/components/ui.tsx`) counts down to `0:00` and stops there. No sound, vibration, banner or callback.
- The server only stores `timer_ends_at`. Nothing ever notices that the time has passed, and the round only changes when the host presses **Next round**.
- Team phones keep voting open regardless (`canVote` in `src/app/team/[token]/page.tsx` checks the phase, not the timer).
- After expiry, the host button still says "Restart 10:00", which suggests the timer is still running.
- Each phone counts using **its own clock**, so a phone whose clock is wrong shows a different time.

**Fix design:**
1. **Work out round status from the stored times**: `ready | running | paused | time_up`. `time_up` = `timer_ends_at <= serverNow`. It's a pure function in `lib/game/rounds.ts` with unit tests.
2. **Send the server time with each update** (`serverNow`), so phones correct for their own clock.
3. **When time is up:**
   - Host / big screen: full-screen "Time's up!" with a chime and a big **Next round** button.
   - Team phones: a "Round over" banner, plus vibration where supported (`navigator.vibrate`; iPhone Safari ignores it).
   - Mobile browsers block sound until the user taps something, so add a "Tap to enable sound" step at round start to unlock audio.
4. **Host chooses what happens at zero** (game setting): *stop and wait for host* (default) or *auto-advance to the next round*.
5. **Optional rule:** lock scoring for a round when its time is up.

---

## 9. Feature: host-configurable rounds and cocktail break (built)

**Today:** the 6 rounds are hard-coded in `ROUNDS` (`src/lib/constants.ts`): five 10-minute tastings and a 15-minute cocktail round after Round 3. They're used in the host play page, the team page, `/api/host/event` and `setPhase` (`TOTAL_ROUNDS`).

**New: settings chosen when creating a game** (and editable until play starts):

| Setting | Type | Default | Limits |
|---|---|---|---|
| Number of tasting rounds | number | 5 | 1–12 |
| Minutes per tasting round | number | 10 | 1–60 |
| Include a cocktail round? | yes/no | yes | |
| Cocktail round length (min) | number | 15 | 1–60 |
| Cocktail round comes after round… | number | 3 | 1 – (tasting rounds − 1) |
| When the timer hits zero | choice | Stop and wait for host | or Auto-advance |

**Design:**
- Store settings in `games.settings` (jsonb), checked with a `zod` schema.
- A pure function `buildRounds(settings) → RoundDef[]` in `lib/game/rounds.ts` replaces the `ROUNDS` constant. Every screen and API reads rounds from it, so numbering and labels stay right. For example, with no cocktail round, "Round 4" follows "Round 3" directly.
- Store the generated rounds with the game when play starts, so changing settings mid-game can't renumber rounds in progress.
- The UI shows a live preview in the create-game wizard: "Round 1 · 10 min → Round 2 → Round 3 → 🍸 Cocktail · 15 min → Round 4 → Round 5 — total 1 h 05 min".
- Unit tests cover: no cocktail, cocktail after the last allowed round, 1 round, and the maximum number of rounds.

**Can ship before the multi-game refactor:** yes. Add a `settings` column to today's `events` table and a small settings card on `/host`. It moves into the create-game wizard in Phase 2.
