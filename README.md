# VELVET ROPE — Daily 45-Second Comedy Bouncer for Reddit

**Swipe Left to Bounce. Swipe Right to Admit. Swipe Up for Instant VIP.**

VELVET ROPE is a fast, funny, out-of-the-box daily comedy arcade game built natively for Reddit on **Devvit Web** (React 19 + Vite + Hono + built-in Redis). Every night at `00:00 UTC`, a new exclusive nightclub opens with **3 absurd daily door rules** (a Dress Code Ban, a Pass Requirement, and a hilarious VIP Override) and a shared 65-guest queue of illustrated characters trying to talk their way past the velvet rope.

## Live Demo & Links

- **Play Live on Reddit:** https://www.reddit.com/r/velvet_bouncer_da_dev
- **Daily Demo Post:** https://www.reddit.com/r/velvet_bouncer_da_dev/comments/1yc3e8q/velvet_rope_night_3_lounge_404_20261203/
- **Demo Video (<1 min):** https://youtu.be/RxQTunyI2TU
- **Devvit App:** https://developers.reddit.com/apps/velvet-bouncer-daily
- **Devpost Submission:** https://devpost.com/software/velvet-rope

## Updated from Player Feedback (Dec 5)

- **Pre-shift rules clipboard:** tonight's rules are shown before the shift starts, and the 45-second timer only starts when you tap to begin.
- **Cleaner shift report:** the end screen is split into 2 tabs instead of one long scroll.
- **Speakeasy visual pass:** updated club styling and a bigger Join button.
- **Fixes:** mobile scrolling on result screens, more reliable swipes, archive nights no longer reset your daily streak, and typing fixes in Crash Tonight's Line.

---

## How to Play

1. **Click "TAKE THE DOOR (45s)"** on the Art-Deco feed marquee splash card.
2. **Read Tonight's 3 Rules** on the pre-shift brass clipboard (the timer doesn't start until you tap to begin) — for example:
   - 🎩 **NO HATS** (Ban)
   - 🔢 **EVEN PASS #** (Ticket Rule)
   - 🍌 **HOLDING A BANANA = INSTANT VIP!** (Overrides all bans for 2x points!)
3. **Work the 45-Second Shift:**
   - **Swipe LEFT / `←` / `BOUNCE ❌`** — slam a red `DENIED` stamp on rule-breakers.
   - **Swipe RIGHT / `→` / `ADMIT ✅`** — let clean guests past the rope.
   - **Swipe UP / `↑` / `VIP ⭐`** — fast-track VIPs for double points!
4. **Build Your Combo Multiplier (`1x → 5x`)**, laugh at guest excuses, check **"Tonight's Trickster"** (which guest fooled the most Redditors!), and **Post your Shift Report** straight to the Reddit comments.

---

## Features Built for Reddit

- **Art-Deco Midnight Club Splash (`splash.tsx`):** Shows tonight's club name, formatted UTC date, live illustrated guest preview, community-voted rule badge, incoming Friend Challenge badge, and tonight's 3 door rules inline in the Reddit feed.
- **Crash Tonight's Line (Async Redditor Cameos):** After finishing your shift, customize a disguise + 1-line bluff excuse so **real `u/usernames` from the subreddit** (with Snoovatars and live fooled % stats) show up inside the next player's queue!
- **Vote Tomorrow's House Rule (Subreddit Governance Poll):** Vote on tomorrow's absurd Ban Rule in the post-shift poll — live tallies show right in Redis and automatically lock in tomorrow's winning ban rule!
- **Mid-Shift Walkie-Talkie Twists (`src/shared/gameLogic.ts`):** At Guest #11, the club owner calls in a surprise 4th Ban Rule (clock briefly pauses, radio squawk alert fires, and a 4th rule pill pulses live on the clipboard).
- **Shady Bribe Gambling & Time-Bonus Fever Flow:** Rule-breaking guests periodically offer crisp cash (`+350/+450`) — pocket the bribe or risk an Undercover Inspector (`-250`, `-2s`, combo reset)! Spotting VIPs grants `+2s ⏱️`, and hitting an `8x` streak ignites pulsing Fever Mode (`🔥 FEVER`).
- **Shared Deterministic 65-Guest Queue & Wordle-Style Emoji Stamp Cards:** Every Redditor works the exact same queue each UTC day, verified server-side, with spoiler-free emoji stamp rows (`🟩🟥⭐💵🚨`) posted directly to Reddit comments.
- **Native Share Sheet Friend Challenges & 1-Tap Community Join:** Head-to-head Friend Challenges via `showShareSheet` / `getShareData` plus 1-tap `Join r/{subreddit}` subscription.
- **Devvit Journeys Telemetry (Non-PII):** Full `@devvit/analytics` instrumentation (`appReady`, `startJourney`, `progress`, `interaction`, `endJourney`) via `/api/telemetry`.
- **"Tonight's Trickster" & "Bribe Watch" Crowd Stats:** Redis tracks both which guest fooled the most Redditors and what % took the shady bribe.
- **Snoovatar Bouncer Leaderboard, Streaks & Auto Flair:** Tracks daily streaks and updates user flair (`🕶️ Head Bouncer • 🔥 Nd`).
- **Host a Custom Club Night (UGC):** Pick a club name + 3 custom rules (auto-paired with a mid-shift twist) and publish a brand-new playable Club Night directly to the subreddit!
- **7-Day Past Nights Archive & Procedural Web Audio SFX:** Chunky rubber-stamp slams, walkie-talkie squawks, bribe chimes, siren busts, rising combo chimes, VIP fanfares, and a mute toggle.

---

## Development & Deployment

```bash
npm install
npm run test:types   # TypeScript verification
npm run lint         # ESLint check
npm run build        # Production Devvit Web bundle
npm run dev          # Live playtest in your Reddit test subreddit
npm run deploy       # Upload to developers.reddit.com (upload-only for hackathon)
```
