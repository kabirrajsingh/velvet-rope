# VELVET ROPE — Daily 45-Second Comedy Bouncer for Reddit

**Swipe Left to Bounce. Swipe Right to Admit. Swipe Up for VIP.**

- **Live Playable Subreddit:** https://www.reddit.com/r/velvet_bouncer_da_dev
- **Devvit Developer App:** https://developers.reddit.com/apps/velvet-bouncer-daily (`velvet-bouncer-daily` v0.0.2)
- **GitHub Repository:** https://github.com/kabirrajsingh/velvet-rope
- **Demo Video (`< 60s`):** Included in submission (`/marketing/velvet-rope-demo.mp4`)

---

## Devpost Copy-Paste Submission Fields

### Project Name
`VELVET ROPE`

### Tagline (<= 60 chars)
`45s daily Papers Please × Tinder bouncer built on Reddit`

### Inspiration
We wanted a daily Reddit game you genuinely want to open every morning with coffee — **not** another quiet solo grid puzzle, and not something requiring synchronous matchmaking. Inspired by *Papers, Please* rule-checking chaos mixed with Tinder-fast swipe intuition, we asked: *What happens when a hilarious nightclub door queue runs purely on Reddit's async community energy — where Redditors themselves sneak into the next player's line and vote on tomorrow's house rule?*

### What It Does
Every night at **00:00 UTC**, a brand-new exclusive nightclub opens on Reddit with **3 absurd door rules** (a Dress Code Ban like `NO HATS`, a Ticket Rule like `EVEN PASS #`, and a hilarious VIP Override like `🍌 = INSTANT VIP!`), plus a shared deterministic **65-guest queue** of illustrated characters.

- **Inline Live Feed Splash (`splash.tsx`):** Shows tonight's club marquee, illustrated guest preview, community-voted badge, incoming Friend Challenge comparison bar, and all 3 rules directly in the Reddit feed.
- **45-Second Swipe & Stamp Rush:** Swipe/tap/use arrow keys (**Left = Bounce ❌**, **Right = Admit ✅**, **Up = VIP ⭐**) through quirky guests with chunked rubber-stamp slaps, `+2s ⏱️` VIP time bonuses, and **Fever Mode (`8x` streak glow)**.
- **Walkie-Talkie Mid-Shift Twist (Guest #11):** Right as your combo heats up, the club owner radios in a **surprise 4th Ban Rule** (`pickTwistBanRule`) — pausing the clock briefly while pulsing onto your clipboard for the second half of the shift!
- **Shady Bribe Gambling & Bribe Watch:** Select rule-breakers (`BRIBE_SLOTS`) try slipping you `+350` or `+450` points under the clipboard. Pocket the cash or risk getting busted by an **Undercover Inspector (`-250 pts`, `-2s`, combo reset)**! Redis tracks **"Bribe Watch"** across the subreddit.
- **🎭 "Crash Tonight's Line" (Async Redditor Cameos):** After finishing your shift, dress up your own persona (Species, Hat, Held Item, Glasses, Pass), write an 80-character bluff excuse, and join tonight's queue — so **real `u/usernames` from the subreddit** (with Snoovatars) appear inside the next player's line while Redis tracks how many bouncers your cameo fooled!
- **🗳️ "Vote Tomorrow's House Rule" (Subreddit Poll):** Vote for tomorrow's Ban Rule right in post-shift debrief (`POST /api/vote-rule`); the winning community vote automatically locks into tomorrow's `00:00 UTC` club night!
- **Wordle-Style Emoji Stamp Cards, Native Share Sheet & Custom Club Nights:** Post spoiler-free stamp rows (`🟩🟥⭐💵🚨`) straight to Reddit comments, challenge friends via Devvit `showShareSheet` + `getShareData`, join the subreddit in 1 tap, or host your own playable Custom Club Night (`+ Host Night`).

### How We Built It
- **Frontend:** React 19, Vite, Tailwind CSS v4, custom vector SVG character renderer (`GuestAvatar.tsx`), and zero-asset procedural Web Audio synthesis (`audio.ts`) with rubber-stamp thumps, VIP chords, radio squawks, cash chimes, and bust sirens.
- **Backend & Storage:** Hono API on `@devvit/web/server@0.15.4`, backed by Devvit Redis sorted sets, per-night Trickster & Bribe Watch aggregators, real-time Redditor Cameo queues (`crashers:<scope>`), and `00:00 UTC` community rule polls (`poll:<date>`).
- **Reddit-Native Platform Integrations:** `@devvit/web/client` (`requestExpandedMode`, `showShareSheet`, `getShareData`, `navigateTo`), automated `0 0 * * *` daily scheduler posts, dynamic user flairs (`🕶️ Head Bouncer • 🔥 Nd`), `SUBSCRIBE_TO_SUBREDDIT` 1-tap community join, and full non-PII **Devvit Journeys** telemetry via `@devvit/analytics@0.15.4`.
- **Shared Anti-Cheat Engine:** TypeScript deterministic generator and scorer (`src/shared/gameLogic.ts`) shared identically between client and server so every shift (including snapshot-matched Redditor cameos and bribes) is verified server-side.

### Challenges We Ran Into
- Keeping fast swipe animations crisp without double-stamping inputs required a timed fly-off lock paired with a peeking next-guest card stack.
- Preventing race conditions when a new Redditor calls `POST /api/crash-line` while another Redditor is mid-shift required sending a deterministic `guestCrashers` index-to-ID snapshot verified against allowed `CAMEO_SLOTS` on `/api/submit-shift`.
- Wiring `@devvit/analytics@0.15.4` inside a Hono server (without Express) by routing through `TelemetryPluginDefinition` and `@devvit/analytics/shared/reddit`.

### Accomplishments We're Proud Of
- Building an instant, zero-friction daily comedy game that genuinely reflects its own subreddit — real `u/usernames` trying to bluff their way past fellow Redditors and the community voting tomorrow's house rules.
- Zero cold-start friction: seeded cameos (`SEEDED_CRASHERS`), house par bots (`VelvetBot`), and curated Trickster/Bribe stats ensure Day-1 shifts feel packed immediately.

### What We Learned
- Short `45-second` shifts with mid-shift twists (`Guest #11`), risk-reward temptations (`Shady Bribes`), and async user-created cameos (`Crash the Line`) make people replay *one more shift* just to beat a friend's score or see their own cameo stats climb.

### What's Next
- Weekly Club Championship flair tournaments, seasonal guest props, and subreddit moderator custom-event nights.

### Built With
`devvit` `devvit-web` `react` `typescript` `hono` `redis` `tailwindcss` `vite` `webaudio` `journeys`

---

## Subreddit Checklist (`r/velvet_bouncer_da_dev`)
- [x] Uploaded `velvet-bouncer-daily` v`0.0.2` via `devvit upload` (`npm run deploy`)
- [x] Installed v`0.0.2` on `https://www.reddit.com/r/velvet_bouncer_da_dev`
- [ ] **Mod Tools -> Privacy & Discovery:** Set community type to **Public** (strictly `< 200` members for hackathon rules)
- [ ] **Mod Tools -> Community Appearance -> Avatar / Banner:**
  - Icon (`512×512`): `/Users/kabirrajsingh/Developer/competitions/reddit-game-of-the-day/marketing/velvet-rope-icon-512.png`
  - Desktop Banner (`1920×384`): `/Users/kabirrajsingh/Developer/competitions/reddit-game-of-the-day/marketing/velvet-rope-banner-desktop.png`
  - Mobile Banner (`1600×480`): `/Users/kabirrajsingh/Developer/competitions/reddit-game-of-the-day/marketing/velvet-rope-banner-mobile.png`
- [ ] **Mod Tools -> General Settings:** Set description:
  `🕶️ VELVET ROPE — A daily 45-second comedy nightclub bouncer built natively for Reddit! Swipe Left to Bounce ❌, Right to Admit ✅, Up for VIP ⭐. Dodge Walkie-Talkie twists, gamble on shady bribes, crash tonight's line for the next player, and vote tomorrow's house rule at 00:00 UTC.`
