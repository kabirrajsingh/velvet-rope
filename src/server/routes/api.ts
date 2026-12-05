import { Hono } from 'hono';
import { context, redis, reddit } from '@devvit/web/server';
import {
  BAN_RULES,
  buildGuestQueue,
  CAMEO_SLOTS,
  evaluateGuest,
  getDailyClubNight,
  getRecentDates,
  getTodayUTC,
  getTomorrowRuleCandidates,
  getTomorrowUTC,
  injectLineCrashers,
  PASS_RULES,
  pickTwistBanRule,
  sanitizeBluffQuote,
  scoreShift,
  SEEDED_CRASHERS,
  TWIST_AT_INDEX,
  VIP_RULES,
} from '../../shared/gameLogic';
import type {
  BanRuleId,
  BouncerRankEntry,
  BribeCrowdStat,
  ClubNightDef,
  CrashLineRequest,
  CrashLineResponse,
  CreateCustomClubRequest,
  CreateCustomClubResponse,
  CustomClubDef,
  InitClubPayload,
  LineCrasher,
  PlayerShiftProgress,
  ShiftSubmission,
  SubmitShiftResponse,
  TomorrowPollState,
  VoteRuleRequest,
} from '../../shared/types';
import { createCustomClubPost } from '../core/post';

type ErrorResponse = { status: 'error'; message: string };

export const api = new Hono();

function emptyProgress(): PlayerShiftProgress {
  return {
    played: false,
    shifts: 0,
    bestScore: 0,
    bestAccuracy: 0,
    bestStreak: 0,
    bestGuests: 0,
  };
}

async function getCurrentBouncer(): Promise<{
  username: string;
  snoovatarUrl?: string | undefined;
}> {
  try {
    const user = await reddit.getCurrentUser();
    if (user) {
      let snoovatarUrl: string | undefined;
      try {
        snoovatarUrl = (await user.getSnoovatarUrl()) ?? undefined;
      } catch {
        snoovatarUrl = undefined;
      }
      return { username: user.username, snoovatarUrl };
    }
  } catch {
    // fallback
  }
  try {
    const username = await reddit.getCurrentUsername();
    return { username: username ?? 'anonymous' };
  } catch {
    return { username: 'anonymous' };
  }
}

async function loadLeaderboard(lbKey: string): Promise<BouncerRankEntry[]> {
  const top = await redis.zRange(lbKey, 0, 9, { by: 'rank', reverse: true });
  const entries: BouncerRankEntry[] = [];
  for (let i = 0; i < top.length; i++) {
    const row = top[i]!;
    const metaRaw = await redis.get(`lbmeta:${lbKey}:${row.member}`);
    const meta = metaRaw
      ? (JSON.parse(metaRaw) as { accuracy: number; guests: number; snoovatarUrl?: string })
      : { accuracy: 100, guests: 0 };
    entries.push({
      username: row.member,
      snoovatarUrl: meta.snoovatarUrl,
      score: Math.round(row.score),
      accuracy: meta.accuracy,
      guests: meta.guests,
      rank: i + 1,
    });
  }

  if (entries.length < 3) {
    entries.push({
      username: 'VelvetBot (House Par)',
      score: 2600,
      accuracy: 92,
      guests: 18,
      rank: entries.length + 1,
    });
    entries.sort((a, b) => b.score - a.score);
    entries.forEach((e, idx) => {
      e.rank = idx + 1;
    });
  }

  return entries.slice(0, 10);
}

async function loadStreak(username: string): Promise<{ streak: number; bestStreak: number }> {
  if (!username || username === 'anonymous') return { streak: 0, bestStreak: 0 };
  const raw = await redis.get(`streak:${username}`);
  if (!raw) return { streak: 0, bestStreak: 0 };
  const parsed = JSON.parse(raw) as { streak: number; bestStreak: number };
  return { streak: parsed.streak ?? 0, bestStreak: parsed.bestStreak ?? 0 };
}

async function updateStreak(
  username: string,
  date: string
): Promise<{ streak: number; bestStreak: number }> {
  if (!username || username === 'anonymous') return { streak: 0, bestStreak: 0 };
  const key = `streak:${username}`;
  const raw = await redis.get(key);
  const state = raw
    ? (JSON.parse(raw) as { lastDate: string; streak: number; bestStreak: number })
    : { lastDate: '', streak: 0, bestStreak: 0 };

  if (state.lastDate === date) return { streak: state.streak, bestStreak: state.bestStreak };
  const prevDay = new Date(Date.parse(`${date}T00:00:00Z`) - 86400000).toISOString().slice(0, 10);
  const nextStreak = state.lastDate === prevDay ? state.streak + 1 : 1;
  const nextBest = Math.max(state.bestStreak, nextStreak);
  await redis.set(key, JSON.stringify({ lastDate: date, streak: nextStreak, bestStreak: nextBest }));
  return { streak: nextStreak, bestStreak: nextBest };
}

async function tryUpdateFlair(username: string, streak: number, bestScore: number) {
  if (!username || username === 'anonymous' || !context.subredditName) return;
  try {
    const title = bestScore >= 4000 ? 'Head Bouncer' : bestScore >= 2000 ? 'VIP Doorman' : 'Rookie';
    await reddit.setUserFlair({
      subredditName: context.subredditName,
      username,
      text: `🕶️ ${title} • 🔥 ${streak}d`,
    });
  } catch {
    // ignore if flairs disabled
  }
}

async function loadHardestGuest(
  scopeKey: string
): Promise<{ name: string; failPct: number } | undefined> {
  const raw = await redis.get(`tricky:${scopeKey}`);
  if (!raw) return undefined;
  const counts = JSON.parse(raw) as Record<string, { miss: number; seen: number }>;
  let bestName: string | undefined;
  let bestPct = 0;
  for (const [name, stat] of Object.entries(counts)) {
    if (stat.seen < 2) continue;
    const pct = Math.round((stat.miss / stat.seen) * 100);
    if (pct > bestPct) {
      bestPct = pct;
      bestName = name;
    }
  }
  return bestName ? { name: bestName, failPct: bestPct } : undefined;
}

async function loadBribeStat(scopeKey: string, club: ClubNightDef): Promise<BribeCrowdStat | undefined> {
  const g7 = club.guests[6];
  if (!g7) return undefined;
  const raw = await redis.get(`bribe:${scopeKey}`);
  if (raw) {
    const parsed = JSON.parse(raw) as { took: number; seen: number };
    if (parsed.seen >= 2) {
      return {
        guestName: g7.name,
        tookPct: Math.round((parsed.took / parsed.seen) * 100),
        outcome: g7.bribeOutcome ?? 'cash',
      };
    }
  }
  return {
    guestName: g7.name,
    tookPct: g7.bribeOutcome === 'busted' ? 42 : 61,
    outcome: g7.bribeOutcome ?? 'cash',
  };
}

async function loadRawRealCrashers(scopeKey: string): Promise<LineCrasher[]> {
  const raw = await redis.get(`crashers:${scopeKey}`);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as LineCrasher[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function loadCrashers(scopeKey: string): Promise<LineCrasher[]> {
  const real = await loadRawRealCrashers(scopeKey);
  if (real.length >= 3) return real.slice(0, CAMEO_SLOTS.length);
  const existingNames = new Set(real.map((c) => c.username));
  const padded = [...real];
  for (const seed of SEEDED_CRASHERS) {
    if (padded.length >= 3) break;
    if (!existingNames.has(seed.username)) padded.push(seed);
  }
  return padded;
}

type StoredPoll = {
  voters: Record<string, BanRuleId>;
};

async function loadWinningVotedBan(dateStr: string): Promise<BanRuleId | undefined> {
  const raw = await redis.get(`poll:${dateStr}`);
  if (!raw) return undefined;
  try {
    const parsed = JSON.parse(raw) as StoredPoll;
    const candidates = new Set<BanRuleId>(getTomorrowRuleCandidates(dateStr));
    const counts = new Map<BanRuleId, number>();
    for (const vote of Object.values(parsed.voters ?? {})) {
      if (candidates.has(vote)) {
        counts.set(vote, (counts.get(vote) ?? 0) + 1);
      }
    }
    let bestRule: BanRuleId | undefined;
    let bestVotes = 0;
    for (const [ruleId, votes] of counts.entries()) {
      if (votes > bestVotes) {
        bestVotes = votes;
        bestRule = ruleId;
      }
    }
    return bestVotes >= 1 ? bestRule : undefined;
  } catch {
    return undefined;
  }
}

async function loadTomorrowPoll(tomorrowDate: string, username: string): Promise<TomorrowPollState> {
  const candidates = getTomorrowRuleCandidates(tomorrowDate);
  const raw = await redis.get(`poll:${tomorrowDate}`);
  let voters: Record<string, BanRuleId> = {};
  if (raw) {
    try {
      voters = (JSON.parse(raw) as StoredPoll).voters ?? {};
    } catch {
      voters = {};
    }
  }
  const counts = new Map<BanRuleId, number>();
  for (const r of candidates) counts.set(r, 0);
  for (const vote of Object.values(voters)) {
    if (counts.has(vote)) counts.set(vote, (counts.get(vote) ?? 0) + 1);
  }
  const totalVotes = Array.from(counts.values()).reduce((sum, v) => sum + v, 0);
  const userVote = username && username !== 'anonymous' ? voters[username] : undefined;

  return {
    tomorrowDate,
    options: candidates.map((ruleId) => {
      const rule = BAN_RULES[ruleId];
      const votes = counts.get(ruleId) ?? 0;
      const pct = totalVotes > 0 ? Math.round((votes / totalVotes) * 100) : 0;
      return {
        ruleId,
        icon: rule.icon,
        shortLabel: rule.shortLabel,
        votes,
        pct,
      };
    }),
    totalVotes,
    ...(userVote && candidates.includes(userVote) ? { userVote } : {}),
  };
}

api.get('/init', async (c) => {
  const { postId } = context;
  const queryDate = c.req.query('date');
  const bouncer = await getCurrentBouncer();
  const streakInfo = await loadStreak(bouncer.username);

  let mode: 'daily' | 'custom' = 'daily';
  let date = queryDate && /^\d{4}-\d{2}-\d{2}$/.test(queryDate) ? queryDate : getTodayUTC();
  let customClub: CustomClubDef | undefined;

  if (postId && !queryDate) {
    const metaRaw = await redis.get(`post:${postId}:meta`);
    if (metaRaw) {
      const meta = JSON.parse(metaRaw) as {
        mode: 'daily' | 'custom';
        date?: string;
        customClubId?: string;
      };
      if (meta.mode === 'custom' && meta.customClubId) {
        const clubRaw = await redis.get(`custom:${meta.customClubId}`);
        if (clubRaw) {
          mode = 'custom';
          customClub = JSON.parse(clubRaw) as CustomClubDef;
        }
      } else if (meta.date) {
        date = meta.date;
      }
    }
  }

  const tomorrowDate = getTomorrowUTC();

  if (mode === 'custom' && customClub) {
    const scopeKey = `custom:${customClub.id}`;
    const progRaw = await redis.get(`prog:custom:${customClub.id}:${bouncer.username}`);
    const progress: PlayerShiftProgress = progRaw
      ? (JSON.parse(progRaw) as PlayerShiftProgress)
      : emptyProgress();
    const [leaderboard, hardestGuest, bribeStat, crashers, tomorrowPoll] = await Promise.all([
      loadLeaderboard(`lb:custom:${customClub.id}`),
      loadHardestGuest(scopeKey),
      loadBribeStat(scopeKey, customClub),
      loadCrashers(scopeKey),
      loadTomorrowPoll(tomorrowDate, bouncer.username),
    ]);
    const hydratedCustom: CustomClubDef = {
      ...customClub,
      guests: injectLineCrashers(customClub, crashers).guests,
    };

    return c.json<InitClubPayload>({
      postId: postId ?? 'local',
      subredditName: context.subredditName,
      mode: 'custom',
      username: bouncer.username,
      snoovatarUrl: bouncer.snoovatarUrl,
      streak: streakInfo.streak,
      bestStreak: streakInfo.bestStreak,
      customClub: hydratedCustom,
      progress,
      leaderboard,
      hardestGuest,
      bribeStat,
      crashersCount: crashers.length,
      myCrasher: crashers.find((x) => x.username === bouncer.username),
      tomorrowPoll,
      recentDates: getRecentDates(7),
    });
  }

  const votedBan = await loadWinningVotedBan(date);
  const baseNight = getDailyClubNight(date, votedBan);
  const scopeKey = `daily:${date}`;
  const progRaw = await redis.get(`prog:daily:${date}:${bouncer.username}`);
  const progress: PlayerShiftProgress = progRaw
    ? (JSON.parse(progRaw) as PlayerShiftProgress)
    : emptyProgress();
  const [leaderboard, hardestGuest, bribeStat, crashers, tomorrowPoll] = await Promise.all([
    loadLeaderboard(`lb:daily:${date}`),
    loadHardestGuest(scopeKey),
    loadBribeStat(scopeKey, baseNight),
    loadCrashers(scopeKey),
    loadTomorrowPoll(tomorrowDate, bouncer.username),
  ]);
  const night = injectLineCrashers(baseNight, crashers);

  return c.json<InitClubPayload>({
    postId: postId ?? 'local',
    subredditName: context.subredditName,
    mode: 'daily',
    username: bouncer.username,
    snoovatarUrl: bouncer.snoovatarUrl,
    streak: streakInfo.streak,
    bestStreak: streakInfo.bestStreak,
    night,
    progress,
    leaderboard,
    hardestGuest,
    bribeStat,
    crashersCount: crashers.length,
    myCrasher: crashers.find((x) => x.username === bouncer.username),
    tomorrowPoll,
    recentDates: getRecentDates(7),
  });
});

api.post('/submit-shift', async (c) => {
  const body = await c.req.json<ShiftSubmission>();
  const bouncer = await getCurrentBouncer();

  let baseClub: ClubNightDef;
  let progKey: string;
  let scopeKey: string;
  let lbKey: string;
  let shiftDate: string | undefined;

  if (body.customClubId) {
    const raw = await redis.get(`custom:${body.customClubId}`);
    if (!raw) {
      return c.json<ErrorResponse>({ status: 'error', message: 'Custom club not found' }, 404);
    }
    baseClub = JSON.parse(raw) as CustomClubDef;
    progKey = `prog:custom:${baseClub.id}:${bouncer.username}`;
    scopeKey = `custom:${baseClub.id}`;
    lbKey = `lb:custom:${baseClub.id}`;
  } else {
    const date = /^\d{4}-\d{2}-\d{2}$/.test(body.date) ? body.date : getTodayUTC();
    shiftDate = date;
    const votedBan = await loadWinningVotedBan(date);
    baseClub = getDailyClubNight(date, votedBan);
    progKey = `prog:daily:${date}:${bouncer.username}`;
    scopeKey = `daily:${date}`;
    lbKey = `lb:daily:${date}`;
  }

  const crashers = await loadCrashers(scopeKey);
  const club = injectLineCrashers(baseClub, crashers, body.guestCrashers);

  // Server-side deterministic verification
  const decisions = (body.decisions ?? []).slice(0, club.guests.length);
  const result = scoreShift(club.guests, decisions);

  // Track Trickster, Bribe Watch, and Redditor Cameo Fooled % stats!
  try {
    const trickyKey = `tricky:${scopeKey}`;
    const raw = await redis.get(trickyKey);
    const counts: Record<string, { miss: number; seen: number }> = raw
      ? (JSON.parse(raw) as Record<string, { miss: number; seen: number }>)
      : {};
    const cameoStats = new Map<string, { seen: number; fooled: number }>();

    for (let i = 0; i < decisions.length; i++) {
      const g = club.guests[i]!;
      const cur = counts[g.name] ?? { miss: 0, seen: 0 };
      cur.seen += 1;
      const d = decisions[i]!;
      const isMiss = d === 'bribe' ? g.bribeOutcome !== 'cash' : d !== g.expected;
      if (isMiss) cur.miss += 1;
      counts[g.name] = cur;

      if (g.crasherId) {
        const cs = cameoStats.get(g.crasherId) ?? { seen: 0, fooled: 0 };
        cs.seen += 1;
        if (isMiss) cs.fooled += 1;
        cameoStats.set(g.crasherId, cs);
      }
    }
    await redis.set(trickyKey, JSON.stringify(counts));

    if (cameoStats.size > 0) {
      const real = await loadRawRealCrashers(scopeKey);
      let updated = false;
      for (const rc of real) {
        const delta = cameoStats.get(rc.id);
        if (delta) {
          rc.seenCount += delta.seen;
          rc.fooledCount += delta.fooled;
          updated = true;
        }
      }
      if (updated) {
        await redis.set(`crashers:${scopeKey}`, JSON.stringify(real));
      }
    }

    if (decisions.length > 6) {
      const bribeKey = `bribe:${scopeKey}`;
      const bRaw = await redis.get(bribeKey);
      const bCur = bRaw ? (JSON.parse(bRaw) as { took: number; seen: number }) : { took: 0, seen: 0 };
      bCur.seen += 1;
      if (decisions[6] === 'bribe') bCur.took += 1;
      await redis.set(bribeKey, JSON.stringify(bCur));
    }
  } catch {
    // Non-critical stat
  }

  const progRaw = await redis.get(progKey);
  const progress: PlayerShiftProgress = progRaw
    ? (JSON.parse(progRaw) as PlayerShiftProgress)
    : emptyProgress();

  progress.played = true;
  progress.shifts += 1;
  if (result.score >= progress.bestScore) {
    progress.bestScore = result.score;
    progress.bestAccuracy = result.accuracy;
    progress.bestStreak = Math.max(progress.bestStreak, result.maxStreak);
    progress.bestGuests = Math.max(progress.bestGuests, result.guestsHandled);
  }
  await redis.set(progKey, JSON.stringify(progress));

  if (bouncer.username !== 'anonymous') {
    await Promise.all([
      redis.zAdd(lbKey, { member: bouncer.username, score: progress.bestScore }),
      redis.set(
        `lbmeta:${lbKey}:${bouncer.username}`,
        JSON.stringify({
          accuracy: progress.bestAccuracy,
          guests: progress.bestGuests,
          snoovatarUrl: bouncer.snoovatarUrl,
        })
      ),
    ]);
  }

  let streak = (await loadStreak(bouncer.username)).streak;
  const today = getTodayUTC();
  if (!body.customClubId && shiftDate === today) {
    const st = await updateStreak(bouncer.username, today);
    streak = st.streak;
    await tryUpdateFlair(bouncer.username, streak, progress.bestScore);
  }

  const [leaderboard, hardestGuest, bribeStat, latestCrashers] = await Promise.all([
    loadLeaderboard(lbKey),
    loadHardestGuest(scopeKey),
    loadBribeStat(scopeKey, club),
    loadCrashers(scopeKey),
  ]);
  const rank = leaderboard.find((e) => e.username === bouncer.username)?.rank ?? 0;

  return c.json<SubmitShiftResponse>({
    result,
    progress,
    streak,
    rank,
    leaderboard,
    hardestGuest,
    bribeStat,
    crashersCount: latestCrashers.length,
    myCrasher: latestCrashers.find((x) => x.username === bouncer.username),
  });
});

api.post('/share-comment', async (c) => {
  const { postId } = context;
  if (!postId) return c.json<ErrorResponse>({ status: 'error', message: 'Missing postId' }, 400);
  const { text } = await c.req.json<{ text: string }>();
  if (!text || text.trim().length === 0 || text.length > 600) {
    return c.json<ErrorResponse>({ status: 'error', message: 'Invalid shift report' }, 400);
  }
  try {
    await reddit.submitComment({ id: postId, text: text.trim(), runAs: 'USER' });
    return c.json({ status: 'ok' });
  } catch (err) {
    console.error('share-comment error:', err);
    return c.json<ErrorResponse>(
      { status: 'error', message: 'Could not post comment — copied to clipboard!' },
      400
    );
  }
});

api.post('/create-custom', async (c) => {
  const body = await c.req.json<CreateCustomClubRequest>();
  const bouncer = await getCurrentBouncer();
  const clubName = (body.clubName?.trim() || 'Club Chaos').slice(0, 36);
  const banRule = BAN_RULES[body.banRule] ? body.banRule : 'no-hats';
  const passRule = PASS_RULES[body.passRule] ? body.passRule : 'even-pass';
  const vipRule = VIP_RULES[body.vipRule] ? body.vipRule : 'vip-banana';

  const clubId = `c-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const twistBanRule = pickTwistBanRule(banRule);
  const custom: CustomClubDef = {
    id: clubId,
    date: getTodayUTC(),
    nightNumber: 0,
    clubName,
    tagline: `Custom Door Rules by u/${bouncer.username}`,
    banRule,
    passRule,
    vipRule,
    rules: [BAN_RULES[banRule], PASS_RULES[passRule], VIP_RULES[vipRule]],
    twistAtIndex: TWIST_AT_INDEX,
    twistBanRule,
    twistRule: BAN_RULES[twistBanRule],
    guests: buildGuestQueue(`custom:${clubId}`, banRule, passRule, vipRule, twistBanRule, 65),
    creator: bouncer.username,
    creatorSnoovatar: bouncer.snoovatarUrl,
    createdAt: new Date().toISOString(),
  };

  try {
    const { post, postUrl } = await createCustomClubPost(custom);
    return c.json<CreateCustomClubResponse>({ postId: post.id, postUrl, clubId: custom.id });
  } catch (err) {
    console.error('create-custom error:', err);
    return c.json<ErrorResponse>({ status: 'error', message: 'Failed to open custom club.' }, 500);
  }
});

api.post('/subscribe', async (c) => {
  try {
    await reddit.subscribeToCurrentSubreddit();
    return c.json({ status: 'ok', subredditName: context.subredditName ?? 'this community' });
  } catch (err) {
    console.error('subscribe error:', err);
    return c.json<ErrorResponse>(
      { status: 'error', message: 'Join from the subreddit header for nightly shifts!' },
      400
    );
  }
});

api.post('/crash-line', async (c) => {
  const body = await c.req.json<CrashLineRequest>();
  const bouncer = await getCurrentBouncer();

  let scopeKey: string;
  let club: ClubNightDef;

  if (body.customClubId) {
    const raw = await redis.get(`custom:${body.customClubId}`);
    if (!raw) {
      return c.json<ErrorResponse>({ status: 'error', message: 'Custom club not found' }, 404);
    }
    club = JSON.parse(raw) as CustomClubDef;
    scopeKey = `custom:${club.id}`;
  } else {
    const date = body.date && /^\d{4}-\d{2}-\d{2}$/.test(body.date) ? body.date : getTodayUTC();
    const votedBan = await loadWinningVotedBan(date);
    club = getDailyClubNight(date, votedBan);
    scopeKey = `daily:${date}`;
  }

  const passNum = Math.max(10, Math.min(99, Math.round(Number(body.passNumber) || 42)));
  const crasher: LineCrasher = {
    id: `u-${bouncer.username}-${Date.now().toString(36)}`,
    username: bouncer.username,
    snoovatarUrl: bouncer.snoovatarUrl,
    species: body.species,
    hat: body.hat,
    glasses: body.glasses,
    mustache: Boolean(body.mustache),
    shirt: body.shirt,
    item: body.item,
    passNumber: passNum,
    passYear: body.passYear === 2025 ? 2025 : 2026,
    passTier: body.passTier === 'gold' || body.passTier === 'silver' ? body.passTier : 'paper',
    skinTone: '#f5cba7',
    quote: sanitizeBluffQuote(body.quote ?? ''),
    seenCount: 0,
    fooledCount: 0,
  };

  const existing = await loadRawRealCrashers(scopeKey);
  const filtered = existing.filter((x) => x.username !== bouncer.username);
  const nextList = [crasher, ...filtered].slice(0, 20);
  await redis.set(`crashers:${scopeKey}`, JSON.stringify(nextList));

  const merged = await loadCrashers(scopeKey);
  const evalRes = evaluateGuest(
    {
      index: CAMEO_SLOTS[0],
      id: crasher.id,
      name: `u/${crasher.username}`,
      species: crasher.species,
      hat: crasher.hat,
      glasses: crasher.glasses,
      mustache: crasher.mustache,
      shirt: crasher.shirt,
      item: crasher.item,
      passNumber: crasher.passNumber,
      passYear: crasher.passYear,
      passTier: crasher.passTier,
      skinTone: crasher.skinTone,
    },
    club.banRule,
    club.passRule,
    club.vipRule
  );

  return c.json<CrashLineResponse>({
    crasher,
    totalCrashers: merged.length,
    expected: evalRes.expected,
  });
});

api.post('/vote-rule', async (c) => {
  const body = await c.req.json<VoteRuleRequest>();
  const bouncer = await getCurrentBouncer();
  const tomorrowDate =
    body.tomorrowDate && /^\d{4}-\d{2}-\d{2}$/.test(body.tomorrowDate)
      ? body.tomorrowDate
      : getTomorrowUTC();
  if (tomorrowDate <= getTodayUTC()) {
    return c.json<ErrorResponse>(
      { status: 'error', message: "Voting for today's rule has closed" },
      400
    );
  }
  const candidates = getTomorrowRuleCandidates(tomorrowDate);
  if (!candidates.includes(body.ruleId)) {
    return c.json<ErrorResponse>({ status: 'error', message: 'Invalid rule candidate' }, 400);
  }

  const key = `poll:${tomorrowDate}`;
  const raw = await redis.get(key);
  let voters: Record<string, BanRuleId> = {};
  if (raw) {
    try {
      voters = (JSON.parse(raw) as StoredPoll).voters ?? {};
    } catch {
      voters = {};
    }
  }
  const voterKey =
    bouncer.username && bouncer.username !== 'anonymous'
      ? bouncer.username
      : `anon-${Date.now().toString(36)}`;
  voters[voterKey] = body.ruleId;
  await redis.set(key, JSON.stringify({ voters }));

  const updated = await loadTomorrowPoll(tomorrowDate, bouncer.username);
  return c.json<TomorrowPollState>(updated);
});
