import './index.css';

import { telemetry } from '@devvit/analytics/client/reddit';
import { getShareData, navigateTo, showShareSheet } from '@devvit/web/client';
import {
  type PointerEvent as ReactPointerEvent,
  StrictMode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createRoot } from 'react-dom/client';
import {
  BAN_RULES,
  evaluateGuest,
  formatDisplayDate,
  getDailyClubNight,
  getRecentDates,
  getTimeUntilNextUTC,
  getTodayUTC,
  getTomorrowRuleCandidates,
  getTomorrowUTC,
  injectLineCrashers,
  PASS_RULES,
  scoreShift,
  SEEDED_CRASHERS,
  SHIFT_DURATION_SEC,
  VIP_RULES,
} from '../shared/gameLogic';
import {
  type ClubChallengePayload,
  encodeClubChallenge,
  parseClubChallenge,
} from '../shared/shareChallenge';
import type {
  BanRuleId,
  ClubNightDef,
  CrashLineResponse,
  CreateCustomClubResponse,
  Decision,
  Glasses,
  Guest,
  Hat,
  HeldItem,
  InitClubPayload,
  PassRuleId,
  PassTier,
  ShiftResult,
  ShirtColor,
  Species,
  StampKind,
  SubmitShiftResponse,
  TomorrowPollState,
  VipRuleId,
} from '../shared/types';
import { clubAudio } from './audio';
import { GuestAvatar } from './GuestAvatar';

type ViewMode = 'briefing' | 'playing' | 'debrief' | 'archive' | 'host' | 'crash';

const BLUFF_PRESETS = [
  'Bro I’m literally the DJ’s cousin, check the clipboard!',
  'Technically this hat is a medical scalp warmer.',
  'Wait, 2025 was basically last week—let me slide!',
  'I brought fresh bananas for the VIP booth!',
];

const STAMP_EMOJI: Record<StampKind, string> = {
  admit: '🟩',
  bounce: '🟥',
  vip: '⭐',
  bribe: '💵',
  busted: '🚨',
  miss: '❌',
};

function makeLocalFallback(date: string): InitClubPayload {
  const night = injectLineCrashers(getDailyClubNight(date), SEEDED_CRASHERS);
  const tomorrow = getTomorrowUTC(date);
  const candidates = getTomorrowRuleCandidates(tomorrow);
  return {
    postId: 'local',
    mode: 'daily',
    username: 'bouncer',
    streak: 1,
    bestStreak: 1,
    night,
    progress: {
      played: false,
      shifts: 0,
      bestScore: 0,
      bestAccuracy: 0,
      bestStreak: 0,
      bestGuests: 0,
    },
    leaderboard: [
      {
        username: 'VelvetBot (House Par)',
        score: 2600,
        accuracy: 92,
        guests: 18,
        rank: 1,
      },
    ],
    hardestGuest: { name: 'Sir Quacksalot', failPct: 48 },
    bribeStat: night.guests[6]
      ? {
          guestName: night.guests[6].name,
          tookPct: 58,
          outcome: night.guests[6].bribeOutcome ?? 'cash',
        }
      : undefined,
    crashersCount: SEEDED_CRASHERS.length,
    tomorrowPoll: {
      tomorrowDate: tomorrow,
      options: candidates.map((ruleId) => ({
        ruleId,
        icon: BAN_RULES[ruleId].icon,
        shortLabel: BAN_RULES[ruleId].shortLabel,
        votes: 0,
        pct: 0,
      })),
      totalVotes: 0,
    },
    recentDates: getRecentDates(7),
  };
}

export const App = () => {
  const [init, setInit] = useState<InitClubPayload | null>(null);
  const [view, setView] = useState<ViewMode>('briefing');
  const [guestIdx, setGuestIdx] = useState(0);
  const [decisions, setDecisions] = useState<Decision[]>([]);
  const [timeLeft, setTimeLeft] = useState(SHIFT_DURATION_SEC);
  const [timeDeltaBadge, setTimeDeltaBadge] = useState<string | null>(null);
  const [liveScore, setLiveScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [twistBanner, setTwistBanner] = useState(false);
  const [flyingOut, setFlyingOut] = useState<{
    x: number;
    rot: number;
    label: string;
    tone: 'admit' | 'bounce' | 'vip' | 'bribe' | 'busted';
  } | null>(null);
  const [feedback, setFeedback] = useState<{
    ok: boolean;
    stamp: Decision;
    text: string;
    points: string;
  } | null>(null);
  const [shaking, setShaking] = useState(false);
  const [shiftResult, setShiftResult] = useState<ShiftResult | null>(null);
  const [muted, setMuted] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);
  const [postedComment, setPostedComment] = useState(false);
  const [subscribed, setSubscribed] = useState(false);
  const [subscribing, setSubscribing] = useState(false);
  const [nextNightIn, setNextNightIn] = useState(() => getTimeUntilNextUTC());
  const [incomingChallenge] = useState<ClubChallengePayload | null>(() => {
    try {
      return parseClubChallenge(getShareData());
    } catch {
      return null;
    }
  });

  // Drag-to-swipe card state
  const [dragOffset, setDragOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const dragStartRef = useRef<{ x: number; y: number } | null>(null);
  const decisionsRef = useRef<Decision[]>([]);
  const finishedRef = useRef(false);
  const stampLockRef = useRef(false);
  const journeyActiveRef = useRef(false);

  // Host a Club Night (UGC) state
  const [hostName, setHostName] = useState('Club Banana');
  const [hostBan, setHostBan] = useState<BanRuleId>('no-hats');
  const [hostPass, setHostPass] = useState<PassRuleId>('even-pass');
  const [hostVip, setHostVip] = useState<VipRuleId>('vip-banana');
  const [publishing, setPublishing] = useState(false);

  // Crash the Line (Async Redditor Cameo) & Poll state
  const [crashSpecies, setCrashSpecies] = useState<Species>('snoo');
  const [crashHat, setCrashHat] = useState<Hat>('tophat');
  const [crashGlasses, setCrashGlasses] = useState<Glasses>('shades');
  const [crashMustache, setCrashMustache] = useState(false);
  const [crashShirt, setCrashShirt] = useState<ShirtColor>('crimson');
  const [crashItem, setCrashItem] = useState<HeldItem>('banana');
  const [crashPassNumber, setCrashPassNumber] = useState(42);
  const [crashPassYear, setCrashPassYear] = useState<2025 | 2026>(2026);
  const [crashPassTier, setCrashPassTier] = useState<PassTier>('gold');
  const [crashQuote, setCrashQuote] = useState(BLUFF_PRESETS[0]!);
  const [crashing, setCrashing] = useState(false);
  const [votingRule, setVotingRule] = useState(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2600);
  }, []);

  const flashTimeDelta = useCallback((badge: string) => {
    setTimeDeltaBadge(badge);
    setTimeout(() => setTimeDeltaBadge((cur) => (cur === badge ? null : cur)), 950);
  }, []);

  const loadNight = useCallback(async (date?: string) => {
    const qs = date ? `?date=${encodeURIComponent(date)}` : '';
    setPostedComment(false);
    try {
      const res = await fetch(`/api/init${qs}`);
      if (!res.ok) throw new Error('no api');
      const data = (await res.json()) as InitClubPayload;
      setInit(data);
      setView('briefing');
    } catch {
      setInit(makeLocalFallback(date ?? getTodayUTC()));
      setView('briefing');
    }
  }, []);

  useEffect(() => {
    void telemetry.appReady().catch(() => {});
    let active = true;
    fetch('/api/init')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('no api'))))
      .then((data: InitClubPayload) => {
        if (active) setInit(data);
      })
      .catch(() => {
        if (active) setInit(makeLocalFallback(getTodayUTC()));
      });
    const utcTick = window.setInterval(() => {
      setNextNightIn(getTimeUntilNextUTC());
    }, 30000);
    return () => {
      active = false;
      window.clearInterval(utcTick);
    };
  }, []);

  const activeClub: ClubNightDef | null = useMemo(() => {
    if (!init) return null;
    if (init.mode === 'custom' && init.customClub) return init.customClub;
    return init.night ?? null;
  }, [init]);

  const finishShift = useCallback(
    async (finalDecisions: Decision[]) => {
      if (finishedRef.current || !init || !activeClub) return;
      finishedRef.current = true;
      stampLockRef.current = false;
      clubAudio.playBell();

      const localRes = scoreShift(activeClub.guests, finalDecisions);
      setShiftResult(localRes);
      setView('debrief');

      if (journeyActiveRef.current) {
        journeyActiveRef.current = false;
        void telemetry
          .endJourney({
            complete: true,
            game: {
              win: localRes.accuracy >= 70,
              score: localRes.score,
            },
          })
          .catch(() => {});
      }

      try {
        const guestCrashers = activeClub.guests
          .filter((g) => Boolean(g.crasherId))
          .map((g) => ({ index: g.index, crasherId: g.crasherId! }));
        const res = await fetch('/api/submit-shift', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            date: activeClub.date,
            customClubId: init.mode === 'custom' ? init.customClub?.id : undefined,
            decisions: finalDecisions,
            guestCrashers,
          }),
        });
        if (!res.ok) return;
        const data = (await res.json()) as SubmitShiftResponse;
        setShiftResult(data.result);
        setInit((prev) =>
          prev
            ? {
                ...prev,
                progress: data.progress,
                streak: data.streak,
                leaderboard: data.leaderboard,
                hardestGuest: data.hardestGuest,
                bribeStat: data.bribeStat,
                crashersCount: data.crashersCount,
                myCrasher: data.myCrasher,
              }
            : prev
        );
      } catch {
        setInit((prev) => {
          if (!prev) return prev;
          const better = localRes.score >= prev.progress.bestScore;
          return {
            ...prev,
            progress: {
              played: true,
              shifts: prev.progress.shifts + 1,
              bestScore: better ? localRes.score : prev.progress.bestScore,
              bestAccuracy: better ? localRes.accuracy : prev.progress.bestAccuracy,
              bestStreak: Math.max(prev.progress.bestStreak, localRes.maxStreak),
              bestGuests: Math.max(prev.progress.bestGuests, localRes.guestsHandled),
            },
          };
        });
      }
    },
    [activeClub, init]
  );

  const startShift = useCallback(() => {
    finishedRef.current = false;
    stampLockRef.current = false;
    decisionsRef.current = [];
    setDecisions([]);
    setGuestIdx(0);
    setTimeLeft(SHIFT_DURATION_SEC);
    setLiveScore(0);
    setStreak(0);
    setFeedback(null);
    setTwistBanner(false);
    setFlyingOut(null);
    setShiftResult(null);
    setDragOffset({ x: 0, y: 0 });
    setView('playing');

    journeyActiveRef.current = true;
    void telemetry.startJourney().catch(() => {});
  }, []);

  // 45-second countdown timer (pauses cleanly during 1.6s Walkie-Talkie Twist callout!)
  useEffect(() => {
    if (view !== 'playing' || twistBanner) return;
    const id = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          void finishShift(decisionsRef.current);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [view, twistBanner, finishShift]);

  const handleDecision = useCallback(
    (choice: Decision) => {
      if (view !== 'playing' || !activeClub || finishedRef.current || stampLockRef.current || twistBanner) {
        return;
      }
      const guest = activeClub.guests[guestIdx];
      if (!guest) return;
      if (choice === 'bribe' && !guest.bribeOffer) return;

      stampLockRef.current = true;
      const nextDecisions = [...decisionsRef.current, choice];
      decisionsRef.current = nextDecisions;
      setDecisions(nextDecisions);

      let flyTone: 'admit' | 'bounce' | 'vip' | 'bribe' | 'busted' =
        choice === 'admit' ? 'admit' : choice === 'bounce' ? 'bounce' : choice === 'vip' ? 'vip' : 'bribe';
      let flyLabel =
        choice === 'admit' ? 'ADMITTED' : choice === 'bounce' ? 'DENIED' : choice === 'vip' ? '★ VIP ★' : '💵 CASH!';

      if (choice === 'bribe' && guest.bribeOffer) {
        void telemetry.interaction({ action: 'take_bribe' }).catch(() => {});
        if (guest.bribeOutcome === 'cash') {
          const nextStreak = streak + 1;
          setStreak(nextStreak);
          setLiveScore((s) => s + guest.bribeOffer!);
          clubAudio.playBribeCash();
          setFeedback({
            ok: true,
            stamp: 'bribe',
            text: '💰 SHADY TIP POCKETED!',
            points: `+${guest.bribeOffer}`,
          });
        } else {
          flyTone = 'busted';
          flyLabel = '🚨 BUSTED!';
          setStreak(0);
          setLiveScore((s) => Math.max(0, s - 250));
          setTimeLeft((t) => Math.max(1, t - 2));
          flashTimeDelta('-2s ⏱️');
          clubAudio.playBustedSiren();
          setShaking(true);
          setTimeout(() => setShaking(false), 380);
          setFeedback({
            ok: false,
            stamp: 'bribe',
            text: '🚨 UNDERCOVER INSPECTOR!',
            points: '-250',
          });
        }
      } else {
        const ok = choice === guest.expected;
        if (ok) {
          const nextStreak = streak + 1;
          const mult = Math.min(5, 1 + Math.floor(nextStreak / 4));
          const pts = (choice === 'vip' ? 200 : 100) * mult;
          setStreak(nextStreak);
          setLiveScore((s) => s + pts);
          if (choice === 'vip') {
            setTimeLeft((t) => Math.min(SHIFT_DURATION_SEC + 15, t + 2));
            flashTimeDelta('+2s ⏱️');
          }
          clubAudio.playCorrect(nextStreak, choice === 'vip');
          setFeedback({
            ok: true,
            stamp: choice,
            text: choice === 'vip' ? `★ VIP +2s! (${mult}x)` : `NICE CALL! (${mult}x)`,
            points: `+${pts}`,
          });
        } else {
          setStreak(0);
          setLiveScore((s) => Math.max(0, s - 50));
          setTimeLeft((t) => Math.max(1, t - 2));
          flashTimeDelta('-2s ⏱️');
          clubAudio.playWrong();
          setShaking(true);
          setTimeout(() => setShaking(false), 340);
          setFeedback({
            ok: false,
            stamp: choice,
            text: `Oops! ${guest.reason}`,
            points: '-50',
          });
        }
      }

      if (guestIdx === 4 && journeyActiveRef.current) {
        void telemetry.progress({ progress: 0.4, action: 'mid_shift' }).catch(() => {});
      }

      setFlyingOut({
        x: choice === 'bounce' ? -240 : choice === 'admit' ? 240 : choice === 'vip' ? 0 : 180,
        rot: choice === 'bounce' ? -14 : choice === 'admit' ? 14 : 0,
        label: flyLabel,
        tone: flyTone,
      });

      window.setTimeout(() => {
        setFlyingOut(null);
        setDragOffset({ x: 0, y: 0 });
        stampLockRef.current = false;

        const nextIdx = guestIdx + 1;
        if (nextIdx >= activeClub.guests.length) {
          void finishShift(nextDecisions);
          return;
        }
        setGuestIdx(nextIdx);
        if (nextIdx === activeClub.twistAtIndex) {
          clubAudio.playRadioTwist();
          setTwistBanner(true);
          if (journeyActiveRef.current) {
            void telemetry.progress({ progress: 0.75, action: 'radio_twist' }).catch(() => {});
          }
          window.setTimeout(() => setTwistBanner(false), 1600);
        }
      }, 135);
    },
    [activeClub, finishShift, flashTimeDelta, guestIdx, streak, twistBanner, view]
  );

  // Keyboard shortcuts (← Bounce, → Admit, ↑ VIP, ↓/B Take Bribe)
  useEffect(() => {
    if (view !== 'playing') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        handleDecision('bounce');
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        handleDecision('admit');
      } else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        handleDecision('vip');
      } else if (e.key === 'ArrowDown' || e.key === 'b' || e.key === 'B') {
        e.preventDefault();
        handleDecision('bribe');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [view, handleDecision]);

  // Pointer swipe handlers
  const onCardPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (stampLockRef.current || twistBanner) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStartRef.current = { x: e.clientX, y: e.clientY };
    setIsDragging(true);
  };
  const onCardPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragStartRef.current) return;
    setDragOffset({
      x: e.clientX - dragStartRef.current.x,
      y: e.clientY - dragStartRef.current.y,
    });
  };
  const onCardPointerUp = () => {
    if (!dragStartRef.current) return;
    dragStartRef.current = null;
    setIsDragging(false);
    if (dragOffset.y < -65 && Math.abs(dragOffset.y) > Math.abs(dragOffset.x)) {
      handleDecision('vip');
    } else if (dragOffset.x > 65) {
      handleDecision('admit');
    } else if (dragOffset.x < -65) {
      handleDecision('bounce');
    } else {
      setDragOffset({ x: 0, y: 0 });
    }
  };

  const buildShiftCard = (): string => {
    if (!init || !activeClub) return '';
    const r = shiftResult ?? {
      score: init.progress.bestScore,
      accuracy: init.progress.bestAccuracy,
      guestsHandled: init.progress.bestGuests,
      maxStreak: init.progress.bestStreak,
      vipsSpotted: 0,
      stamps: [] as StampKind[],
    };
    const stampRow =
      r.stamps.length > 0
        ? r.stamps.slice(0, 14).map((s) => STAMP_EMOJI[s]).join('')
        : '🟩🟥⭐🟩🟥';
    const header =
      init.mode === 'custom'
        ? `🎟️ **VELVET ROPE** — "${activeClub.clubName}"`
        : `🕶️ **VELVET ROPE — Night #${activeClub.nightNumber}** (${activeClub.clubName})`;
    return [
      header,
      stampRow,
      `🏆 **${r.score} pts** | 🎟️ ${r.guestsHandled} Guests | 🎯 ${r.accuracy}% Accuracy | 🔥 ${r.maxStreak}x Streak`,
      `Rules: ${activeClub.rules.map((x) => `${x.icon} ${x.shortLabel}`).join(' • ')}`,
    ].join('\n');
  };

  const handleShareComment = async () => {
    const text = buildShiftCard();
    setSharing(true);
    void telemetry.interaction({ action: 'share_comment' }).catch(() => {});
    try {
      const res = await fetch('/api/share-comment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      });
      if (res.ok) {
        setPostedComment(true);
        showToast('Shift report posted to Reddit comments!');
      } else {
        await navigator.clipboard?.writeText(text);
        showToast('Copied shift report to clipboard!');
      }
    } catch {
      await navigator.clipboard?.writeText(text);
      showToast('Copied shift report to clipboard!');
    } finally {
      setSharing(false);
    }
  };

  const handleChallengeFriend = async () => {
    if (!init || !activeClub) return;
    const score = shiftResult?.score ?? init.progress.bestScore;
    const accuracy = shiftResult?.accuracy ?? init.progress.bestAccuracy;
    const guestsHandled = shiftResult?.guestsHandled ?? init.progress.bestGuests;
    const maxStreak = shiftResult?.maxStreak ?? init.progress.bestStreak;
    const label =
      init.mode === 'custom'
        ? activeClub.clubName
        : `VELVET ROPE #${activeClub.nightNumber}`;
    const data = encodeClubChallenge({
      date: activeClub.date,
      clubName: activeClub.clubName,
      challenger: init.username,
      score,
      accuracy,
      guestsHandled,
      maxStreak,
      ...(init.postId && init.postId !== 'local' ? { postId: init.postId } : {}),
    });
    const shareText = `🕶️ ${label}: I scored ${score} pts (${accuracy}% across ${guestsHandled} guests)! Think you can work the door faster?`;
    void telemetry.interaction({ action: 'challenge_friend' }).catch(() => {});
    try {
      await showShareSheet({
        title: `Beat my shift at ${activeClub.clubName}`,
        text: shareText,
        data,
        ...(init.postId && init.postId.startsWith('t3_')
          ? { post: init.postId as `t3_${string}` }
          : {}),
      });
      showToast('Challenge sheet opened!');
    } catch {
      await navigator.clipboard?.writeText(shareText);
      showToast('Challenge summary copied to clipboard!');
    }
  };

  const handleSubscribeSubreddit = async () => {
    if (subscribing || subscribed) return;
    setSubscribing(true);
    void telemetry.interaction({ action: 'subscribe_sub' }).catch(() => {});
    try {
      const res = await fetch('/api/subscribe', { method: 'POST' });
      if (res.ok) {
        setSubscribed(true);
        showToast(`Joined r/${init?.subredditName ?? 'community'} for nightly shifts!`);
      } else {
        showToast('Join from the subreddit header!');
      }
    } catch {
      showToast('Join available inside Reddit!');
    } finally {
      setSubscribing(false);
    }
  };

  const handlePublishClub = async () => {
    setPublishing(true);
    try {
      const res = await fetch('/api/create-custom', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clubName: hostName,
          banRule: hostBan,
          passRule: hostPass,
          vipRule: hostVip,
        }),
      });
      if (!res.ok) {
        showToast('Could not publish custom club');
        return;
      }
      const data = (await res.json()) as CreateCustomClubResponse;
      showToast('Club opened on subreddit! Navigating...');
      try {
        navigateTo(data.postUrl);
      } catch {
        window.open(data.postUrl, '_blank');
      }
    } catch {
      showToast('Publishing requires running inside Reddit Devvit');
    } finally {
      setPublishing(false);
    }
  };

  const handleRandomizeCrash = () => {
    const sp: Species[] = ['snoo', 'cat', 'robot', 'alien', 'duck', 'human'];
    const ht: Hat[] = ['none', 'tophat', 'crown', 'cap', 'beanie'];
    const gl: Glasses[] = ['none', 'shades', 'monocle'];
    const sh: ShirtColor[] = ['crimson', 'emerald', 'cobalt', 'gold', 'violet'];
    const it: HeldItem[] = ['none', 'banana', 'pizza', 'duck', 'espresso', 'briefcase'];
    const tr: PassTier[] = ['paper', 'silver', 'gold'];
    const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)]!;
    setCrashSpecies(pick(sp));
    setCrashHat(pick(ht));
    setCrashGlasses(pick(gl));
    setCrashMustache(Math.random() < 0.35);
    setCrashShirt(pick(sh));
    setCrashItem(pick(it));
    setCrashPassNumber(10 + Math.floor(Math.random() * 89));
    setCrashPassYear(Math.random() < 0.35 ? 2025 : 2026);
    setCrashPassTier(pick(tr));
    setCrashQuote(pick(BLUFF_PRESETS));
  };

  const handleCrashLine = async () => {
    if (!init || !activeClub || crashing) return;
    setCrashing(true);
    void telemetry.interaction({ action: 'crash_line' }).catch(() => {});
    try {
      const res = await fetch('/api/crash-line', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          species: crashSpecies,
          hat: crashHat,
          glasses: crashGlasses,
          mustache: crashMustache,
          shirt: crashShirt,
          item: crashItem,
          passNumber: crashPassNumber,
          passYear: crashPassYear,
          passTier: crashPassTier,
          quote: crashQuote,
          date: activeClub.date,
          customClubId: init.mode === 'custom' ? init.customClub?.id : undefined,
        }),
      });
      if (!res.ok) {
        showToast('Could not enter tonight’s line!');
        return;
      }
      const data = (await res.json()) as CrashLineResponse;
      setInit((prev) =>
        prev
          ? {
              ...prev,
              crashersCount: data.totalCrashers,
              myCrasher: data.crasher,
            }
          : prev
      );
      showToast(`You’re in tonight’s queue! Bouncers must ${data.expected.toUpperCase()} u/${data.crasher.username}!`);
      setView('debrief');
    } catch {
      showToast('Entering the live queue requires Reddit Devvit');
    } finally {
      setCrashing(false);
    }
  };

  const handleVoteRule = async (ruleId: BanRuleId) => {
    if (!init || votingRule) return;
    setVotingRule(true);
    void telemetry.interaction({ action: 'vote_rule', actionDetails: ruleId }).catch(() => {});
    try {
      const res = await fetch('/api/vote-rule', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ruleId,
          tomorrowDate: init.tomorrowPoll.tomorrowDate,
        }),
      });
      if (!res.ok) return;
      const poll = (await res.json()) as TomorrowPollState;
      setInit((prev) => (prev ? { ...prev, tomorrowPoll: poll } : prev));
      showToast(`Voted ${BAN_RULES[ruleId].shortLabel} for tomorrow!`);
    } catch {
      showToast('Voting available inside Reddit!');
    } finally {
      setVotingRule(false);
    }
  };

  if (!init || !activeClub) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-[#180914] text-[#f6d58e] text-sm">
        Unlocking the Velvet Rope...
      </div>
    );
  }

  const currentGuest = activeClub.guests[guestIdx];
  const nextGuest = activeClub.guests[guestIdx + 1];
  const twistActive = view === 'playing' && guestIdx >= activeClub.twistAtIndex;
  const feverActive = streak >= 8;
  const dragIntent: Decision | null =
    dragOffset.y < -45 && Math.abs(dragOffset.y) > Math.abs(dragOffset.x)
      ? 'vip'
      : dragOffset.x > 45
        ? 'admit'
        : dragOffset.x < -45
          ? 'bounce'
          : null;
  const currentMult = Math.min(5, 1 + Math.floor(streak / 4));
  const challengeDiff =
    incomingChallenge && shiftResult ? shiftResult.score - incomingChallenge.score : 0;

  return (
    <div className="relative w-full h-full flex flex-col bg-gradient-to-b from-[#240b1d] via-[#180914] to-[#0f050c] text-[#fdf6e3] overflow-hidden">
      {/* Art-Deco Nightclub Header */}
      <header className="flex items-center justify-between px-3.5 py-2 bg-[#12060f]/95 border-b border-[#d4a853]/35 z-20 gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-black tracking-[0.16em] text-sm sm:text-base text-[#f6d58e]">
            VELVET ROPE
          </span>
          <span className="hidden sm:inline-block text-xs text-rose-200/80 truncate">
            {activeClub.clubName}
          </span>
        </div>

        {view === 'playing' && (
          <div className="flex items-center gap-1.5 text-xs font-black">
            <span
              className={`px-2.5 py-1 rounded-full border ${
                timeLeft <= 8
                  ? 'bg-rose-600 border-rose-300 text-white animate-pulse'
                  : 'bg-[#d4a853]/15 border-[#d4a853]/50 text-[#f6d58e]'
              }`}
            >
              ⏱️ {timeLeft}s
            </span>
            {timeDeltaBadge && (
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] font-black ${
                  timeDeltaBadge.startsWith('+')
                    ? 'bg-emerald-500 text-white'
                    : 'bg-rose-600 text-white'
                }`}
              >
                {timeDeltaBadge}
              </span>
            )}
            <span className="px-2.5 py-1 rounded-full bg-white/10 border border-white/15 text-white">
              {liveScore} pts
            </span>
            {streak >= 2 && (
              <span
                className={`px-2 py-1 rounded-full border ${
                  feverActive
                    ? 'bg-gradient-to-r from-amber-400 to-rose-500 border-yellow-200 text-[#180914]'
                    : 'bg-amber-500/25 border-amber-300/60 text-amber-200'
                }`}
              >
                {feverActive ? `🔥 FEVER ${currentMult}x` : `🔥 ${streak} (${currentMult}x)`}
              </span>
            )}
          </div>
        )}

        <div className="flex items-center gap-1.5">
          {view !== 'playing' && (
            <>
              <button
                onClick={() => {
                  void telemetry.interaction({ action: 'archive_open' }).catch(() => {});
                  setView('archive');
                }}
                className="px-2 py-1 rounded-lg text-xs bg-white/10 hover:bg-white/15 border border-[#d4a853]/30 cursor-pointer"
                title="Past 7 Nights"
              >
                📅
              </button>
              <button
                onClick={() => {
                  void telemetry.interaction({ action: 'host_open' }).catch(() => {});
                  setView('host');
                }}
                className="px-2.5 py-1 rounded-lg text-xs font-bold bg-[#d4a853]/20 hover:bg-[#d4a853]/35 border border-[#d4a853]/50 text-[#f6d58e] cursor-pointer"
              >
                + Host Night
              </button>
            </>
          )}
          <button
            onClick={() => {
              const next = !muted;
              clubAudio.muted = next;
              setMuted(next);
            }}
            className="px-2 py-1 rounded-lg text-xs bg-white/5 hover:bg-white/15 border border-white/10 cursor-pointer"
          >
            {muted ? '🔇' : '🔊'}
          </button>
        </div>
      </header>

      {/* Tonight's Rules Clipboard Strip (plus live Walkie-Talkie Twist Rule at Guest #11!) */}
      {(view === 'briefing' || view === 'playing') && (
        <div className="px-3 py-2 bg-[#2a0f22]/90 border-b border-[#d4a853]/25 flex flex-wrap items-center justify-center gap-2 z-10">
          {activeClub.rules.map((r) => (
            <div
              key={r.id}
              className={`px-3 py-1 rounded-lg text-xs font-extrabold border flex items-center gap-1.5 shadow-sm ${
                r.kind === 'vip'
                  ? 'bg-gradient-to-r from-amber-500/25 to-yellow-400/25 border-amber-300 text-amber-200'
                  : r.kind === 'ban'
                    ? 'bg-rose-500/20 border-rose-400/60 text-rose-100'
                    : 'bg-sky-500/20 border-sky-400/50 text-sky-100'
              }`}
            >
              <span className="text-sm">{r.icon}</span>
              <span>{r.shortLabel}</span>
            </div>
          ))}
          {twistActive && (
            <div className="px-3 py-1 rounded-lg text-xs font-black border-2 border-fuchsia-300 bg-fuchsia-600/45 text-white flex items-center gap-1.5 shadow-md animate-pulse">
              <span>📻</span>
              <span>{activeClub.twistRule.shortLabel}</span>
            </div>
          )}
        </div>
      )}

      {/* MAIN CONTENT */}
      <main className="relative flex-1 flex flex-col items-center justify-center p-3 overflow-y-auto">
        {/* VIEW 1: PRE-SHIFT BRIEFING */}
        {view === 'briefing' && (
          <div className="w-full max-w-md rounded-2xl bg-[#fdf6e3] text-[#1e1019] border-2 border-[#d4a853] p-5 shadow-[0_12px_45px_rgba(0,0,0,0.6)] flex flex-col gap-3.5">
            {incomingChallenge && (
              <div className="px-3 py-1.5 rounded-xl bg-[#be123c] text-[#fdf6e3] text-xs font-black text-center">
                ⚔️ Beat u/{incomingChallenge.challenger}: {incomingChallenge.score} pts ({incomingChallenge.accuracy}%)
              </div>
            )}

            <div className="text-center border-b-2 border-dashed border-[#d4a853]/60 pb-2.5">
              <div className="text-[11px] font-black uppercase tracking-[0.2em] text-[#9a3412]">
                {init.mode === 'custom'
                  ? 'Custom Club Dispatch'
                  : `Night #${activeClub.nightNumber} • ${formatDisplayDate(activeClub.date)}`}
              </div>
              <h2 className="text-2xl font-black text-[#180914] mt-0.5">{activeClub.clubName}</h2>
              <p className="text-xs text-[#5c4352] italic">{activeClub.tagline}</p>
              <div className="mt-1.5 flex items-center justify-center gap-1.5 flex-wrap">
                {activeClub.votedByCommunity && (
                  <span className="px-2 py-0.5 rounded-full bg-emerald-100 border border-emerald-400 text-[10px] font-black text-emerald-900">
                    🗳️ Rule Voted by r/{init.subredditName ?? 'Community'}!
                  </span>
                )}
                <span className="px-2 py-0.5 rounded-full bg-amber-100 border border-amber-400 text-[10px] font-black text-amber-950">
                  🎭 {init.crashersCount} Redditors in Tonight&apos;s Line
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              {activeClub.rules.map((r) => (
                <div
                  key={r.id}
                  className={`p-2.5 rounded-xl border-2 flex items-center gap-3 ${
                    r.kind === 'vip'
                      ? 'bg-amber-100 border-amber-400'
                      : r.kind === 'ban'
                        ? 'bg-rose-50 border-rose-300'
                        : 'bg-sky-50 border-sky-300'
                  }`}
                >
                  <span className="text-2xl">{r.icon}</span>
                  <div>
                    <div className="text-xs font-black tracking-wide">{r.shortLabel}</div>
                    <div className="text-[11px] text-[#4a3442]">{r.detail}</div>
                  </div>
                </div>
              ))}
            </div>

            <div className="px-3 py-2 rounded-xl bg-fuchsia-100 border border-fuchsia-300 text-[11px] text-fuchsia-950 font-semibold text-center">
              📻 Manager calls in a <b>surprise 4th rule</b> mid-shift! Watch for 💵 shady bribes (+2s on VIPs!).
            </div>

            <button
              onClick={startShift}
              className="w-full py-3 rounded-xl font-black text-sm tracking-wider uppercase text-[#fdf6e3] bg-[#be123c] hover:bg-[#9f1239] border-b-4 border-[#6b0820] active:translate-y-0.5 transition cursor-pointer shadow-lg"
            >
              🕶️ OPEN THE VELVET ROPE
            </button>
          </div>
        )}

        {/* VIEW 2: ACTIVE 45-SECOND SHIFT */}
        {view === 'playing' && currentGuest && (
          <div className="relative w-full max-w-sm flex flex-col items-center gap-3">
            {/* Instant Feedback Toast Banner */}
            <div className="h-7 flex items-center justify-center">
              {feedback && (
                <div
                  className={`px-3 py-1 rounded-full text-xs font-black tracking-wide shadow ${
                    feedback.ok
                      ? 'bg-emerald-500/25 border border-emerald-400 text-emerald-200'
                      : 'bg-rose-600/35 border border-rose-400 text-rose-100'
                  }`}
                >
                  {feedback.text} <span className="ml-1 opacity-90">{feedback.points}</span>
                </div>
              )}
            </div>

            {/* Walkie-Talkie Mid-Shift Twist Overlay */}
            {twistBanner && (
              <div className="absolute inset-x-0 top-12 z-40 rounded-2xl bg-gradient-to-br from-fuchsia-900 to-[#180914] border-2 border-fuchsia-300 p-4 text-center shadow-2xl">
                <div className="text-xs font-black uppercase tracking-widest text-fuchsia-200">
                  📻 WALKIE-TALKIE CALL FROM THE OWNER!
                </div>
                <div className="text-lg font-black text-white mt-1">
                  NEW RULE: {activeClub.twistRule.icon} {activeClub.twistRule.shortLabel}
                </div>
                <div className="text-xs text-fuchsia-100 mt-0.5">{activeClub.twistRule.detail}</div>
              </div>
            )}

            {/* Card Stack Container with Peeking Next Guest Card Behind */}
            <div className="relative w-full">
              {nextGuest && (
                <div className="pointer-events-none absolute inset-0 translate-y-2.5 scale-[0.96] rounded-3xl bg-[#efe3c8] border-2 border-[#d4a853]/50 opacity-75 flex items-end justify-center pb-2.5 text-[11px] font-bold text-[#7c5c6e]">
                  Up next: {nextGuest.name}
                </div>
              )}

              {/* Active Swipeable Guest Card */}
              <div
                onPointerDown={onCardPointerDown}
                onPointerMove={onCardPointerMove}
                onPointerUp={onCardPointerUp}
                onPointerCancel={onCardPointerUp}
                style={{
                  transform: flyingOut
                    ? `translate(${flyingOut.x}px, -24px) rotate(${flyingOut.rot}deg)`
                    : `translate(${dragOffset.x}px, ${dragOffset.y * 0.6}px) rotate(${dragOffset.x * 0.06}deg)`,
                  opacity: flyingOut ? 0.15 : 1,
                  transition: isDragging
                    ? 'none'
                    : flyingOut
                      ? 'transform 0.14s ease-in, opacity 0.14s ease-in'
                      : 'transform 0.18s ease-out',
                }}
                className={`relative z-10 w-full rounded-3xl bg-[#fdf6e3] text-[#1e1019] border-4 p-4 shadow-[0_18px_50px_rgba(0,0,0,0.65)] cursor-grab active:cursor-grabbing ${
                  feverActive ? 'border-amber-400 animate-fever' : 'border-[#d4a853]'
                } ${shaking ? 'animate-shake' : ''}`}
              >
                {/* Live Stamp Overlay (flying or dragging) */}
                {(flyingOut || dragIntent) && (
                  <div
                    className={`animate-stamp-pop absolute top-4 left-1/2 -translate-x-1/2 z-20 px-4 py-1 rounded-lg border-4 font-black text-xl tracking-widest uppercase shadow-lg pointer-events-none ${
                      (flyingOut?.tone ?? dragIntent) === 'admit'
                        ? 'border-emerald-600 text-emerald-700 bg-emerald-100/95'
                        : (flyingOut?.tone ?? dragIntent) === 'bounce'
                          ? 'border-rose-600 text-rose-700 bg-rose-100/95'
                          : (flyingOut?.tone ?? dragIntent) === 'bribe'
                            ? 'border-emerald-700 text-emerald-900 bg-amber-200/95'
                            : (flyingOut?.tone ?? dragIntent) === 'busted'
                              ? 'border-red-700 text-red-900 bg-red-200/95'
                              : 'border-amber-500 text-amber-700 bg-amber-100/95'
                    }`}
                  >
                    {flyingOut
                      ? flyingOut.label
                      : dragIntent === 'admit'
                        ? 'ADMITTED'
                        : dragIntent === 'bounce'
                          ? 'DENIED'
                          : '★ VIP ★'}
                  </div>
                )}

                {/* Redditor Cameo Tag if a real subreddit member crashed the queue! */}
                {currentGuest.redditorHandle && (
                  <div className="mb-1.5 px-2.5 py-1 rounded-full bg-gradient-to-r from-[#ff4500]/15 via-amber-400/20 to-[#ff4500]/15 border border-[#ff4500]/40 flex items-center justify-center gap-1.5 text-[11px] font-black text-[#9a3412]">
                    {currentGuest.redditorSnoovatar ? (
                      <img
                        src={currentGuest.redditorSnoovatar}
                        alt=""
                        className="w-4 h-4 rounded-full object-cover"
                      />
                    ) : (
                      <span>🎭</span>
                    )}
                    <span>REDDITOR IN LINE • {currentGuest.redditorHandle}</span>
                  </div>
                )}

                {/* Top row: Guest Name + Pass Ticket */}
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-[#7c5c6e]">
                      Guest #{guestIdx + 1} • {currentGuest.species}
                    </div>
                    <div className="text-lg font-black text-[#180914] leading-tight">
                      {currentGuest.name}
                    </div>
                  </div>

                  {/* VIP Pass Badge */}
                  <div
                    className={`px-2.5 py-1.5 rounded-xl border-2 text-right shadow-sm shrink-0 ${
                      currentGuest.passTier === 'gold'
                        ? 'bg-gradient-to-br from-amber-200 to-yellow-400 border-amber-600 text-amber-950'
                        : currentGuest.passTier === 'silver'
                          ? 'bg-gradient-to-br from-slate-100 to-slate-300 border-slate-500 text-slate-900'
                          : 'bg-[#f5ebd6] border-dashed border-stone-500 text-stone-800'
                    }`}
                  >
                    <div className="text-[9px] font-black uppercase tracking-wider opacity-80">
                      {currentGuest.passTier} PASS
                    </div>
                    <div className="text-base font-black leading-none">
                      #{currentGuest.passNumber}
                    </div>
                    <div
                      className={`text-[10px] font-black mt-0.5 ${
                        currentGuest.passYear === 2025 ? 'text-rose-700' : 'text-emerald-800'
                      }`}
                    >
                      {currentGuest.passYear === 2025 ? 'EXP 2025' : 'VALID 2026'}
                    </div>
                  </div>
                </div>

                {/* Character Portrait */}
                <div className="flex justify-center my-1">
                  <GuestAvatar guest={currentGuest} size={148} />
                </div>

                {/* Speech Bubble */}
                <div className="mt-1.5 px-3 py-2 rounded-xl bg-[#f3e7ce] border border-[#d4a853]/50 text-center text-xs font-semibold italic text-[#3b2330]">
                  &ldquo;{currentGuest.quote}&rdquo;
                </div>

                {/* Shady Bribe Offer Button (High-risk / high-reward gamble!) */}
                {currentGuest.bribeOffer && (
                  <button
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => handleDecision('bribe')}
                    className="mt-2 w-full py-2 rounded-xl font-black text-xs bg-gradient-to-r from-emerald-500 via-amber-300 to-emerald-500 hover:brightness-105 text-[#180914] border-2 border-emerald-800 shadow cursor-pointer"
                  >
                    💵 TAKE BRIBE (+{currentGuest.bribeOffer} pts • Risk Inspector!)
                  </button>
                )}
              </div>
            </div>

            {/* Big Crisp Bouncer Stamp Buttons */}
            <div className="w-full grid grid-cols-3 gap-2">
              <button
                onClick={() => handleDecision('bounce')}
                className="py-3 rounded-2xl font-black text-xs sm:text-sm bg-rose-600 hover:bg-rose-500 text-white border-b-4 border-rose-900 active:translate-y-0.5 transition cursor-pointer shadow-lg"
              >
                ← BOUNCE ❌
              </button>
              <button
                onClick={() => handleDecision('vip')}
                className="py-3 rounded-2xl font-black text-xs sm:text-sm bg-gradient-to-b from-amber-300 to-amber-500 hover:brightness-105 text-[#180914] border-b-4 border-amber-800 active:translate-y-0.5 transition cursor-pointer shadow-lg"
              >
                ↑ VIP ⭐
              </button>
              <button
                onClick={() => handleDecision('admit')}
                className="py-3 rounded-2xl font-black text-xs sm:text-sm bg-emerald-600 hover:bg-emerald-500 text-white border-b-4 border-emerald-900 active:translate-y-0.5 transition cursor-pointer shadow-lg"
              >
                ADMIT ✅ →
              </button>
            </div>
          </div>
        )}

        {/* VIEW 3: SHIFT DEBRIEF & LEADERBOARD */}
        {view === 'debrief' && shiftResult && (
          <div className="w-full max-w-md rounded-2xl bg-[#fdf6e3] text-[#1e1019] border-2 border-[#d4a853] p-5 shadow-2xl flex flex-col gap-3 max-h-[90vh] overflow-y-auto">
            <div className="text-center border-b-2 border-dashed border-[#d4a853]/60 pb-2.5">
              <div className="text-[11px] font-black uppercase tracking-widest text-[#be123c]">
                Shift Complete • {activeClub.clubName}
              </div>
              <div className="text-3xl font-black text-[#180914] mt-0.5">
                {shiftResult.score} pts
              </div>
              <div className="text-xs font-semibold text-[#5c4352]">
                {shiftResult.guestsHandled} Guests • {shiftResult.accuracy}% Acc • 🔥{' '}
                {shiftResult.maxStreak}x Streak • ⭐ {shiftResult.vipsSpotted} VIPs
                {shiftResult.bribesWon > 0 ? ` • 💵 ${shiftResult.bribesWon}` : ''}
                {shiftResult.bribesBusted > 0 ? ` • 🚨 ${shiftResult.bribesBusted}` : ''}
              </div>
              {shiftResult.stamps.length > 0 && (
                <div className="mt-1.5 text-sm tracking-wider">
                  {shiftResult.stamps.slice(0, 14).map((s) => STAMP_EMOJI[s]).join('')}
                </div>
              )}
            </div>

            {incomingChallenge && (
              <div className="px-3 py-1.5 rounded-xl bg-[#f3e7ce] border border-[#d4a853] flex items-center justify-between text-xs font-bold">
                <span>⚔️ vs u/{incomingChallenge.challenger} ({incomingChallenge.score} pts)</span>
                <span className={challengeDiff >= 0 ? 'text-emerald-700 font-black' : 'text-rose-700 font-black'}>
                  {challengeDiff >= 0 ? `+${challengeDiff} Ahead!` : `${challengeDiff} pts`}
                </span>
              </div>
            )}

            <div className="flex flex-col gap-1.5">
              {init.hardestGuest && (
                <div className="px-3 py-1.5 rounded-xl bg-rose-100 border border-rose-300 text-xs text-rose-950 font-semibold text-center">
                  🎭 Tonight&apos;s Trickster: <b>{init.hardestGuest.name}</b> fooled{' '}
                  <b>{init.hardestGuest.failPct}%</b> of Reddit bouncers!
                </div>
              )}
              {init.bribeStat && (
                <div className="px-3 py-1.5 rounded-xl bg-amber-100 border border-amber-300 text-xs text-amber-950 font-semibold text-center">
                  💵 Bribe Watch: <b>{init.bribeStat.tookPct}%</b> took <b>{init.bribeStat.guestName}&apos;s</b> bribe (
                  {init.bribeStat.outcome === 'cash' ? '💰 Paid out!' : '🚨 Undercover bust!'})
                </div>
              )}
            </div>

            <div>
              <div className="text-[11px] font-black uppercase tracking-wider text-[#7c5c6e] mb-1.5">
                Top Bouncers Tonight
              </div>
              <div className="flex flex-col gap-1.5">
                {init.leaderboard.slice(0, 5).map((entry) => (
                  <div
                    key={entry.username}
                    className={`flex items-center justify-between px-3 py-1.5 rounded-xl text-xs border ${
                      entry.username === init.username
                        ? 'bg-amber-200/70 border-amber-500 font-bold'
                        : 'bg-[#f3e7ce] border-[#d4a853]/40'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-black text-[#9a3412] w-5">#{entry.rank}</span>
                      {entry.snoovatarUrl ? (
                        <img
                          src={entry.snoovatarUrl}
                          alt=""
                          className="w-5 h-5 rounded-full object-cover"
                        />
                      ) : (
                        <span>🕶️</span>
                      )}
                      <span className="truncate">{entry.username}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[#5c4352]">{entry.accuracy}%</span>
                      <span className="font-black">{entry.score}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <button
                onClick={() => setView('crash')}
                className="w-full py-2.5 rounded-xl font-black text-xs bg-gradient-to-r from-[#ff4500] to-[#d97706] text-white border-b-4 border-[#9a3412] cursor-pointer shadow"
              >
                {init.myCrasher
                  ? `🎭 In Line as u/${init.myCrasher.username} • Fooled ${init.myCrasher.fooledCount}/${init.myCrasher.seenCount} (Edit Cameo)`
                  : '🎭 Crash Tonight’s Line (Let Next Player Judge You!)'}
              </button>
              <button
                onClick={startShift}
                className="w-full py-2.5 rounded-xl font-black text-sm text-[#fdf6e3] bg-[#be123c] hover:bg-[#9f1239] border-b-4 border-[#6b0820] cursor-pointer"
              >
                ↺ WORK ANOTHER SHIFT (BEAT {init.progress.bestScore})
              </button>
              <button
                disabled={sharing || postedComment}
                onClick={() => void handleShareComment()}
                className={`w-full py-2 rounded-xl text-xs font-black cursor-pointer ${
                  postedComment
                    ? 'bg-emerald-700 text-white cursor-default'
                    : 'bg-[#180914] text-[#f6d58e] hover:bg-[#2a0f22]'
                }`}
              >
                {sharing
                  ? 'Posting...'
                  : postedComment
                    ? '✅ Shift Stamp Card Posted!'
                    : '💬 Post Stamp Card to Comments'}
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => void handleChallengeFriend()}
                  className="py-2 rounded-xl text-xs font-black bg-[#d4a853] hover:brightness-105 text-[#180914] cursor-pointer"
                >
                  📲 Challenge Friend
                </button>
                <button
                  onClick={async () => {
                    await navigator.clipboard?.writeText(buildShiftCard());
                    showToast('Shift report copied!');
                  }}
                  className="py-2 rounded-xl text-xs font-black bg-[#e8d9b8] text-[#180914] border border-[#d4a853] cursor-pointer"
                >
                  📋 Copy Card
                </button>
              </div>
            </div>

            {/* Vote Tomorrow's House Rule (Subreddit Poll) */}
            <div className="rounded-xl bg-[#f3e7ce] border border-[#d4a853]/60 p-3 flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-[11px] font-black uppercase tracking-wider text-[#9a3412]">
                <span>🗳️ Vote Tomorrow&apos;s Rule</span>
                <span className="text-[#5c4352]">
                  {init.tomorrowPoll.totalVotes} vote{init.tomorrowPoll.totalVotes === 1 ? '' : 's'}
                </span>
              </div>
              <div className="flex flex-col gap-1">
                {init.tomorrowPoll.options.map((opt) => {
                  const picked = init.tomorrowPoll.userVote === opt.ruleId;
                  return (
                    <button
                      key={opt.ruleId}
                      disabled={votingRule}
                      onClick={() => void handleVoteRule(opt.ruleId)}
                      className={`relative overflow-hidden px-2.5 py-1.5 rounded-lg text-xs font-bold border text-left flex items-center justify-between cursor-pointer ${
                        picked
                          ? 'border-[#be123c] bg-rose-100 text-[#180914]'
                          : 'border-[#d4a853]/50 bg-[#fdf6e3] hover:bg-amber-50 text-[#1e1019]'
                      }`}
                    >
                      <div
                        className="absolute inset-y-0 left-0 bg-[#d4a853]/25 pointer-events-none transition-all"
                        style={{ width: `${opt.pct}%` }}
                      />
                      <span className="relative z-10 flex items-center gap-1.5">
                        <span>{opt.icon}</span>
                        <span>{opt.shortLabel}</span>
                        {picked && <span className="text-[10px] font-black text-[#be123c]">✓</span>}
                      </span>
                      <span className="relative z-10 text-[11px] font-black text-[#5c4352]">
                        {opt.pct}%
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-[#d4a853]/40 text-[11px] font-bold text-[#5c4352]">
              <span>⏳ Next night in {nextNightIn}</span>
              {init.subredditName && (
                <button
                  disabled={subscribed || subscribing}
                  onClick={() => void handleSubscribeSubreddit()}
                  className="px-2.5 py-1 rounded-lg bg-[#180914] text-[#f6d58e] cursor-pointer"
                >
                  {subscribed ? `✅ Joined r/${init.subredditName}` : `🔔 Join r/${init.subredditName}`}
                </button>
              )}
            </div>
          </div>
        )}

        {/* VIEW 4: PAST 7 NIGHTS ARCHIVE */}
        {view === 'archive' && (
          <div className="w-full max-w-sm rounded-2xl bg-[#fdf6e3] text-[#1e1019] border-2 border-[#d4a853] p-5 shadow-2xl flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-black">📅 Past Club Nights</h2>
              <button
                onClick={() => setView('briefing')}
                className="w-7 h-7 rounded-full bg-[#e8d9b8] font-bold text-xs cursor-pointer"
              >
                ✕
              </button>
            </div>
            <div className="flex flex-col gap-1.5">
              {init.recentDates.map((d, idx) => {
                const n = getDailyClubNight(d);
                return (
                  <button
                    key={d}
                    onClick={() => void loadNight(d)}
                    className="flex items-center justify-between px-3 py-2.5 rounded-xl text-xs bg-[#f3e7ce] hover:bg-amber-200/70 border border-[#d4a853]/50 cursor-pointer text-left"
                  >
                    <span className="font-black">
                      Night #{n.nightNumber} {idx === 0 ? '(Tonight)' : ''}
                    </span>
                    <span className="text-[#5c4352]">
                      {n.clubName} • {formatDisplayDate(d)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* VIEW 6: CRASH TONIGHT'S LINE (ASYNC REDDITOR CAMEO CREATOR) */}
        {view === 'crash' && (
          <div className="w-full max-w-md rounded-2xl bg-[#fdf6e3] text-[#1e1019] border-2 border-[#d4a853] p-4 shadow-2xl flex flex-col gap-2.5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-black">🎭 Crash Tonight&apos;s Line</h2>
                <p className="text-[11px] text-[#5c4352]">
                  The next Redditor in line will have to judge u/{init.username}!
                </p>
              </div>
              <button
                onClick={() => setView('debrief')}
                className="w-7 h-7 rounded-full bg-[#e8d9b8] font-bold text-xs cursor-pointer"
              >
                ✕
              </button>
            </div>

            {(() => {
              const previewGuest: Guest = {
                index: 0,
                id: 'preview',
                name: `u/${init.username}`,
                species: crashSpecies,
                hat: crashHat,
                glasses: crashGlasses,
                mustache: crashMustache,
                shirt: crashShirt,
                item: crashItem,
                passNumber: crashPassNumber,
                passYear: crashPassYear,
                passTier: crashPassTier,
                skinTone: '#f5cba7',
                quote: crashQuote,
                expected: 'admit',
                reason: '',
              };
              const verdict = evaluateGuest(
                previewGuest,
                activeClub.banRule,
                activeClub.passRule,
                activeClub.vipRule
              );
              return (
                <div className="rounded-2xl bg-[#f3e7ce] border border-[#d4a853] p-3 flex items-center gap-3">
                  <GuestAvatar guest={previewGuest} size={92} />
                  <div className="flex-1 min-w-0 flex flex-col gap-1">
                    <div className="text-xs font-black truncate">u/{init.username}</div>
                    <div className="text-[11px] font-bold text-[#5c4352]">
                      Pass #{crashPassNumber} • {crashPassTier.toUpperCase()} • {crashPassYear}
                    </div>
                    <div
                      className={`inline-block self-start px-2 py-0.5 rounded-md text-[10px] font-black ${
                        verdict.expected === 'vip'
                          ? 'bg-amber-300 text-[#180914]'
                          : verdict.expected === 'admit'
                            ? 'bg-emerald-600 text-white'
                            : 'bg-rose-600 text-white'
                      }`}
                    >
                      Bouncers must: {verdict.expected.toUpperCase()}
                    </div>
                    <div className="text-[10px] text-[#5c4352] leading-tight">{verdict.reason}</div>
                  </div>
                </div>
              );
            })()}

            <div className="grid grid-cols-3 gap-1.5 text-[11px] font-bold">
              <label className="flex flex-col gap-0.5">
                Species
                <select
                  value={crashSpecies}
                  onChange={(e) => setCrashSpecies(e.target.value as Species)}
                  className="px-2 py-1 rounded-lg bg-white border border-[#d4a853]"
                >
                  {(['snoo', 'cat', 'robot', 'alien', 'duck', 'human'] as Species[]).map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-0.5">
                Hat
                <select
                  value={crashHat}
                  onChange={(e) => setCrashHat(e.target.value as Hat)}
                  className="px-2 py-1 rounded-lg bg-white border border-[#d4a853]"
                >
                  {(['none', 'tophat', 'crown', 'cap', 'beanie'] as Hat[]).map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-0.5">
                Held Item
                <select
                  value={crashItem}
                  onChange={(e) => setCrashItem(e.target.value as HeldItem)}
                  className="px-2 py-1 rounded-lg bg-white border border-[#d4a853]"
                >
                  {(['none', 'banana', 'pizza', 'duck', 'espresso', 'briefcase'] as HeldItem[]).map((it) => (
                    <option key={it} value={it}>
                      {it}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-0.5">
                Glasses
                <select
                  value={crashGlasses}
                  onChange={(e) => setCrashGlasses(e.target.value as Glasses)}
                  className="px-2 py-1 rounded-lg bg-white border border-[#d4a853]"
                >
                  {(['none', 'shades', 'monocle'] as Glasses[]).map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-0.5">
                Pass #
                <input
                  type="number"
                  min={10}
                  max={99}
                  value={crashPassNumber}
                  onChange={(e) => setCrashPassNumber(Math.max(10, Math.min(99, Number(e.target.value) || 42)))}
                  className="px-2 py-1 rounded-lg bg-white border border-[#d4a853]"
                />
              </label>
              <label className="flex flex-col gap-0.5">
                Pass Year
                <select
                  value={crashPassYear}
                  onChange={(e) => setCrashPassYear(Number(e.target.value) === 2025 ? 2025 : 2026)}
                  className="px-2 py-1 rounded-lg bg-white border border-[#d4a853]"
                >
                  <option value={2026}>2026 (Valid)</option>
                  <option value={2025}>2025 (Expired)</option>
                </select>
              </label>
            </div>

            <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
              <div className="flex items-center gap-2">
                <label className="flex items-center gap-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={crashMustache}
                    onChange={(e) => setCrashMustache(e.target.checked)}
                  />
                  Mustache
                </label>
                <select
                  value={crashPassTier}
                  onChange={(e) => setCrashPassTier(e.target.value as PassTier)}
                  className="px-2 py-0.5 rounded-lg bg-white border border-[#d4a853]"
                >
                  <option value="gold">Gold Pass</option>
                  <option value="silver">Silver Pass</option>
                  <option value="paper">Paper Pass</option>
                </select>
              </div>
              <button
                onClick={handleRandomizeCrash}
                className="px-2.5 py-1 rounded-lg bg-[#e8d9b8] border border-[#d4a853] font-black cursor-pointer"
              >
                🎲 Randomize
              </button>
            </div>

            <label className="text-[11px] font-bold flex flex-col gap-1">
              Your 1-Line Door Bluff (max 80 chars)
              <input
                value={crashQuote}
                onChange={(e) => setCrashQuote(e.target.value)}
                maxLength={80}
                className="px-3 py-1.5 rounded-xl bg-white border border-[#d4a853] text-xs font-semibold"
              />
            </label>

            <button
              disabled={crashing}
              onClick={() => void handleCrashLine()}
              className="w-full py-2.5 rounded-xl font-black text-sm text-white bg-gradient-to-r from-[#ff4500] to-[#d97706] border-b-4 border-[#9a3412] cursor-pointer"
            >
              {crashing ? 'Sneaking into line...' : '🎭 Join Tonight’s Queue →'}
            </button>
          </div>
        )}

        {/* VIEW 5: HOST A CUSTOM CLUB NIGHT (UGC) */}
        {view === 'host' && (
          <div className="w-full max-w-md rounded-2xl bg-[#fdf6e3] text-[#1e1019] border-2 border-[#d4a853] p-5 shadow-2xl flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-black">🎟️ Host a Custom Club Night</h2>
              <button
                onClick={() => setView('briefing')}
                className="w-7 h-7 rounded-full bg-[#e8d9b8] font-bold text-xs cursor-pointer"
              >
                ✕
              </button>
            </div>
            <label className="text-xs font-bold flex flex-col gap-1">
              Club Name
              <input
                value={hostName}
                onChange={(e) => setHostName(e.target.value)}
                maxLength={32}
                className="px-3 py-2 rounded-xl bg-white border border-[#d4a853] text-sm font-bold"
              />
            </label>
            <label className="text-xs font-bold flex flex-col gap-1">
              Rule 1 — Dress Code Ban
              <select
                value={hostBan}
                onChange={(e) => setHostBan(e.target.value as BanRuleId)}
                className="px-3 py-2 rounded-xl bg-white border border-[#d4a853] text-xs font-bold"
              >
                {Object.values(BAN_RULES).map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.icon} {r.shortLabel} — {r.detail}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs font-bold flex flex-col gap-1">
              Rule 2 — Pass Requirement
              <select
                value={hostPass}
                onChange={(e) => setHostPass(e.target.value as PassRuleId)}
                className="px-3 py-2 rounded-xl bg-white border border-[#d4a853] text-xs font-bold"
              >
                {Object.values(PASS_RULES).map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.icon} {r.shortLabel} — {r.detail}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs font-bold flex flex-col gap-1">
              Rule 3 — VIP Override Twist
              <select
                value={hostVip}
                onChange={(e) => setHostVip(e.target.value as VipRuleId)}
                className="px-3 py-2 rounded-xl bg-white border border-[#d4a853] text-xs font-bold"
              >
                {Object.values(VIP_RULES).map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.icon} {r.shortLabel} — {r.detail}
                  </option>
                ))}
              </select>
            </label>
            <button
              disabled={publishing}
              onClick={handlePublishClub}
              className="mt-1 w-full py-2.5 rounded-xl font-black text-sm text-[#fdf6e3] bg-[#be123c] hover:bg-[#9f1239] border-b-4 border-[#6b0820] cursor-pointer"
            >
              {publishing ? 'Opening Doors...' : 'Publish Club Night to Subreddit →'}
            </button>
          </div>
        )}
      </main>

      {/* Live decisions progress footer */}
      {view === 'playing' && (
        <footer className="px-4 py-1.5 bg-[#12060f]/95 border-t border-[#d4a853]/25 flex items-center justify-between text-[11px] text-[#f6d58e]/80">
          <span>Processed: {decisions.length} guests</span>
          <span>Swipe ← Bounce • ↑ VIP • → Admit</span>
        </footer>
      )}

      {toast && (
        <div className="fixed top-14 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-[#180914] border border-[#d4a853] text-xs font-bold text-[#f6d58e] shadow-xl">
          {toast}
        </div>
      )}
    </div>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
