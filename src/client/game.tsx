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
import { BrassClipboardClip } from './ClubDecor';
import { GuestAvatar } from './GuestAvatar';

type ViewMode = 'briefing' | 'playing' | 'debrief' | 'archive' | 'host' | 'crash';

const BLUFF_PRESETS = [
  'Bro I’m literally the DJ’s cousin, check the clipboard!',
  'Technically this hat is a medical scalp warmer.',
  'Wait, 2025 was basically last week—let me slide!',
  'I brought fresh bananas for the VIP booth!',
];

type ShiftDecisionLogEntry = {
  index: number;
  guestName: string;
  quote: string;
  chosen: Decision;
  expected: Decision;
  reason: string;
  stamp: StampKind;
  bribeOffer?: number | undefined;
};

const STAMP_EMOJI: Record<StampKind, string> = {
  admit: '🟩',
  bounce: '🟥',
  vip: '⭐',
  bribe: '💵',
  busted: '🚨',
  miss: '❌',
};

function formatExpectedAction(expected: Decision): string {
  if (expected === 'vip') return 'Swipe Up (VIP)';
  if (expected === 'bounce') return 'Bounce';
  return 'Admit';
}

function formatStampCallout(entry: ShiftDecisionLogEntry): string {
  if (entry.stamp === 'busted') {
    return `Undercover Inspector bust! (${entry.reason} → should ${formatExpectedAction(entry.expected)})`;
  }
  if (entry.stamp === 'bribe') {
    return `Shady bribe paid +${entry.bribeOffer ?? 350} pts!`;
  }
  const coreReason =
    entry.expected === 'admit' ? 'Clean pass' : entry.reason.replace(/\s*—\s*Admit!$/, '');
  if (entry.stamp === 'miss') {
    return `${coreReason} → should ${formatExpectedAction(entry.expected)}`;
  }
  const doneLabel =
    entry.stamp === 'vip' ? 'VIP ✓' : entry.stamp === 'bounce' ? 'Bounced ✓' : 'Admitted ✓';
  return `${coreReason} (${doneLabel})`;
}

function clampPassNumber(raw: string): number {
  const parsed = Number.parseInt(raw, 10);
  return Number.isNaN(parsed) ? 42 : Math.max(10, Math.min(99, parsed));
}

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
  const [twistCanDismiss, setTwistCanDismiss] = useState(false);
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
  const [decisionLog, setDecisionLog] = useState<ShiftDecisionLogEntry[]>([]);
  const [selectedStampIdx, setSelectedStampIdx] = useState<number | null>(null);
  const [muted, setMuted] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);
  const [postedComment, setPostedComment] = useState(false);
  const [subscribed, setSubscribed] = useState(false);
  const [subscribing, setSubscribing] = useState(false);
  const [debriefTab, setDebriefTab] = useState<'community' | 'leaderboard'>('community');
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
  const flyTimerRef = useRef<number | null>(null);
  const twistTimerRef = useRef<number | null>(null);
  const twistDismissTimerRef = useRef<number | null>(null);
  const shiftSeqRef = useRef(0);
  const nightSeqRef = useRef(0);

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
  const [crashPassInput, setCrashPassInput] = useState('42');
  const crashPassNumber = clampPassNumber(crashPassInput);
  const [crashPassYear, setCrashPassYear] = useState<2025 | 2026>(2026);
  const [crashPassTier, setCrashPassTier] = useState<PassTier>('gold');
  const [crashQuote, setCrashQuote] = useState(BLUFF_PRESETS[0]!);
  const [crashing, setCrashing] = useState(false);
  const [votingRule, setVotingRule] = useState(false);

  const clearShiftTimers = useCallback(() => {
    if (flyTimerRef.current !== null) {
      window.clearTimeout(flyTimerRef.current);
      flyTimerRef.current = null;
    }
    if (twistTimerRef.current !== null) {
      window.clearTimeout(twistTimerRef.current);
      twistTimerRef.current = null;
    }
    if (twistDismissTimerRef.current !== null) {
      window.clearTimeout(twistDismissTimerRef.current);
      twistDismissTimerRef.current = null;
    }
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2600);
  }, []);

  const copyToClipboard = useCallback(
    async (text: string, successMsg: string, failMsg = 'Copy unavailable in this browser') => {
      try {
        if (!navigator.clipboard?.writeText) {
          showToast(failMsg);
          return false;
        }
        await navigator.clipboard.writeText(text);
        showToast(successMsg);
        return true;
      } catch {
        showToast(failMsg);
        return false;
      }
    },
    [showToast]
  );

  const flashTimeDelta = useCallback((badge: string) => {
    setTimeDeltaBadge(badge);
    setTimeout(() => setTimeDeltaBadge((cur) => (cur === badge ? null : cur)), 950);
  }, []);

  const loadNight = useCallback(
    async (date?: string) => {
      clearShiftTimers();
      finishedRef.current = true;
      stampLockRef.current = false;
      shiftSeqRef.current += 1;
      const seq = ++nightSeqRef.current;
      const qs = date ? `?date=${encodeURIComponent(date)}` : '';
      setPostedComment(false);
      setShiftResult(null);
      setDecisionLog([]);
      setSelectedStampIdx(null);
      setDebriefTab('community');
      try {
        const res = await fetch(`/api/init${qs}`);
        if (!res.ok) throw new Error('no api');
        const data = (await res.json()) as InitClubPayload;
        if (nightSeqRef.current !== seq) return;
        setInit(data);
        setView('briefing');
      } catch {
        if (nightSeqRef.current !== seq) return;
        setInit(makeLocalFallback(date ?? getTodayUTC()));
        setView('briefing');
      }
    },
    [clearShiftTimers]
  );

  useEffect(() => {
    void telemetry.appReady().catch(() => {});
    let active = true;
    const seq = ++nightSeqRef.current;
    fetch('/api/init')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('no api'))))
      .then((data: InitClubPayload) => {
        if (active && nightSeqRef.current === seq) setInit(data);
      })
      .catch(() => {
        if (active && nightSeqRef.current === seq) setInit(makeLocalFallback(getTodayUTC()));
      });
    const utcTick = window.setInterval(() => {
      setNextNightIn(getTimeUntilNextUTC());
    }, 30000);
    return () => {
      active = false;
      window.clearInterval(utcTick);
      clearShiftTimers();
    };
  }, [clearShiftTimers]);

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
      clearShiftTimers();
      setFlyingOut(null);
      setTwistBanner(false);
      setTwistCanDismiss(false);
      clubAudio.playBell();

      const shiftSeq = shiftSeqRef.current;
      const nightSeq = nightSeqRef.current;
      const localRes = scoreShift(activeClub.guests, finalDecisions);
      const count = Math.min(activeClub.guests.length, finalDecisions.length);
      const log: ShiftDecisionLogEntry[] = [];
      for (let i = 0; i < count; i++) {
        const g = activeClub.guests[i]!;
        const chosen = finalDecisions[i]!;
        const activeTwist = i >= activeClub.twistAtIndex ? activeClub.twistBanRule : undefined;
        const evalRes = evaluateGuest(
          g,
          activeClub.banRule,
          activeClub.passRule,
          activeClub.vipRule,
          activeTwist
        );
        log.push({
          index: i,
          guestName: g.name,
          quote: g.quote,
          chosen,
          expected: evalRes.expected,
          reason: evalRes.reason,
          stamp: localRes.stamps[i] ?? 'miss',
          ...(g.bribeOffer !== undefined ? { bribeOffer: g.bribeOffer } : {}),
        });
      }
      setDecisionLog(log);
      setSelectedStampIdx(null);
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
        if (shiftSeqRef.current !== shiftSeq || nightSeqRef.current !== nightSeq) return;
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
        if (shiftSeqRef.current !== shiftSeq || nightSeqRef.current !== nightSeq) return;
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
    [activeClub, clearShiftTimers, init]
  );

  const startShift = useCallback(() => {
    clearShiftTimers();
    shiftSeqRef.current += 1;
    finishedRef.current = false;
    stampLockRef.current = false;
    dragStartRef.current = null;
    decisionsRef.current = [];
    setDecisions([]);
    setGuestIdx(0);
    setTimeLeft(SHIFT_DURATION_SEC);
    setTimeDeltaBadge(null);
    setShaking(false);
    setLiveScore(0);
    setStreak(0);
    setFeedback(null);
    setTwistBanner(false);
    setTwistCanDismiss(false);
    setFlyingOut(null);
    setShiftResult(null);
    setDecisionLog([]);
    setSelectedStampIdx(null);
    setDragOffset({ x: 0, y: 0 });
    setIsDragging(false);
    setView('playing');

    journeyActiveRef.current = true;
    void telemetry.startJourney().catch(() => {});
  }, [clearShiftTimers]);

  const dismissTwistEarly = useCallback(() => {
    if (!twistBanner || !twistCanDismiss) return;
    if (twistTimerRef.current !== null) {
      window.clearTimeout(twistTimerRef.current);
      twistTimerRef.current = null;
    }
    if (twistDismissTimerRef.current !== null) {
      window.clearTimeout(twistDismissTimerRef.current);
      twistDismissTimerRef.current = null;
    }
    setTwistBanner(false);
    setTwistCanDismiss(false);
  }, [twistBanner, twistCanDismiss]);

  // 45-second countdown timer (pauses cleanly during 2.4s Walkie-Talkie Twist callout!)
  useEffect(() => {
    if (view !== 'playing' || twistBanner) return;
    const id = window.setInterval(() => {
      setTimeLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [view, twistBanner]);

  useEffect(() => {
    if (view === 'playing' && timeLeft <= 0 && !finishedRef.current) {
      void finishShift(decisionsRef.current);
    }
  }, [view, timeLeft, finishShift]);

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

      if (flyTimerRef.current !== null) {
        window.clearTimeout(flyTimerRef.current);
      }
      flyTimerRef.current = window.setTimeout(() => {
        flyTimerRef.current = null;
        if (finishedRef.current) return;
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
          setTwistCanDismiss(false);
          if (journeyActiveRef.current) {
            void telemetry.progress({ progress: 0.75, action: 'radio_twist' }).catch(() => {});
          }
          if (twistTimerRef.current !== null) {
            window.clearTimeout(twistTimerRef.current);
          }
          if (twistDismissTimerRef.current !== null) {
            window.clearTimeout(twistDismissTimerRef.current);
          }
          twistDismissTimerRef.current = window.setTimeout(() => {
            twistDismissTimerRef.current = null;
            if (!finishedRef.current) setTwistCanDismiss(true);
          }, 550);
          twistTimerRef.current = window.setTimeout(() => {
            twistTimerRef.current = null;
            if (finishedRef.current) return;
            setTwistBanner(false);
            setTwistCanDismiss(false);
          }, 2400);
        }
      }, 135);
    },
    [activeClub, finishShift, flashTimeDelta, guestIdx, streak, twistBanner, view]
  );

  // Keyboard shortcuts (Enter/Space on briefing; ← Bounce, → Admit, ↑ VIP, ↓/B Take Bribe while playing)
  useEffect(() => {
    if (view === 'briefing') {
      if (!init) return;
      const onBriefKey = (e: KeyboardEvent) => {
        if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
        const tag = (e.target as HTMLElement | null)?.tagName?.toUpperCase();
        if (tag && ['BUTTON', 'INPUT', 'SELECT', 'TEXTAREA', 'A'].includes(tag)) return;
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          startShift();
        }
      };
      window.addEventListener('keydown', onBriefKey);
      return () => window.removeEventListener('keydown', onBriefKey);
    }
    if (view !== 'playing') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      if (twistBanner) {
        if (twistCanDismiss && (e.key === ' ' || e.key === 'Enter')) {
          e.preventDefault();
          dismissTwistEarly();
        }
        return;
      }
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
  }, [view, init, handleDecision, startShift, twistBanner, twistCanDismiss, dismissTwistEarly]);

  // Pointer swipe handlers
  const onCardPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || stampLockRef.current || twistBanner) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture unavailable
    }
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
  const onCardPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    const start = dragStartRef.current;
    if (!start) return;
    dragStartRef.current = null;
    setIsDragging(false);
    setDragOffset({ x: 0, y: 0 });
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (dy < -65 && Math.abs(dy) > Math.abs(dx)) {
      handleDecision('vip');
    } else if (dx > 65) {
      handleDecision('admit');
    } else if (dx < -65) {
      handleDecision('bounce');
    }
  };
  const onCardPointerCancel = () => {
    dragStartRef.current = null;
    setIsDragging(false);
    setDragOffset({ x: 0, y: 0 });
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
        await copyToClipboard(
          text,
          'Copied shift report to clipboard!',
          'Could not post or copy shift report'
        );
      }
    } catch {
      await copyToClipboard(
        text,
        'Copied shift report to clipboard!',
        'Could not post or copy shift report'
      );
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
      await copyToClipboard(
        shareText,
        'Challenge summary copied to clipboard!',
        'Sharing unavailable in this browser'
      );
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
        if (init?.subredditName) {
          try {
            navigateTo(`https://www.reddit.com/r/${init.subredditName}`);
          } catch {
            // ignore outside Reddit
          }
        }
        showToast('Join from the subreddit header!');
      }
    } catch {
      if (init?.subredditName) {
        try {
          navigateTo(`https://www.reddit.com/r/${init.subredditName}`);
        } catch {
          // ignore outside Reddit
        }
      }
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
    setCrashPassInput(String(10 + Math.floor(Math.random() * 89)));
    setCrashPassYear(Math.random() < 0.35 ? 2025 : 2026);
    setCrashPassTier(pick(tr));
    setCrashQuote(pick(BLUFF_PRESETS));
  };

  const handleCrashLine = async () => {
    if (!init || !activeClub || crashing) return;
    const clampedPass = clampPassNumber(crashPassInput);
    setCrashPassInput(String(clampedPass));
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
          passNumber: clampedPass,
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
      if (!res.ok) {
        const err = (await res.json().catch(() => null)) as { message?: string } | null;
        if (err?.message) showToast(err.message);
        return;
      }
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
      <div className="speakeasy-bg w-full h-full flex flex-col items-center justify-center gap-2 text-[#f5d88e]">
        <div className="font-marquee text-lg font-black tracking-[0.2em]">VELVET ROPE</div>
        <div className="font-stamp text-xs text-[#f5d88e]/70 uppercase">Unlocking the door...</div>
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
    <div className="speakeasy-bg relative w-full h-full flex flex-col text-[#f6ecd7] overflow-hidden">
      {/* Speakeasy Brass Marquee Header */}
      <header className="flex items-center justify-between px-3.5 py-2 bg-[#0f050b]/95 border-b border-[#d4a853]/40 z-20 gap-2 shadow-[0_4px_16px_rgba(0,0,0,0.45)]">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="font-marquee font-black text-sm sm:text-base text-[#f5d88e] tracking-[0.14em] shrink-0">
            VELVET ROPE
          </span>
          <span className="hidden sm:inline-block h-3.5 w-px bg-[#d4a853]/35" />
          <span className="hidden sm:inline-block text-xs text-[#f6ecd7]/75 italic truncate">
            {activeClub.clubName}
          </span>
        </div>

        {view === 'playing' && (
          <div className="flex items-center gap-1.5 font-stamp text-xs font-black">
            <span
              className={`px-2.5 py-0.5 rounded-sm border ${
                twistBanner
                  ? 'bg-[#4c0519] border-[#f5d88e] text-[#f5d88e]'
                  : timeLeft <= 8
                    ? 'bg-[#be123c] border-rose-200 text-white animate-pulse'
                    : 'bg-[#220a18] border-[#d4a853]/65 text-[#f5d88e]'
              }`}
            >
              {twistBanner ? `⏸ ${String(timeLeft).padStart(2, '0')}s` : `${String(timeLeft).padStart(2, '0')}s`}
            </span>
            {timeDeltaBadge && (
              <span
                className={`px-1.5 py-0.5 rounded-sm text-[10px] font-black ${
                  timeDeltaBadge.startsWith('+')
                    ? 'bg-emerald-600 text-white'
                    : 'bg-rose-700 text-white'
                }`}
              >
                {timeDeltaBadge}
              </span>
            )}
            <span className="px-2 py-0.5 rounded-sm bg-[#1c0914] border border-[#d4a853]/30 text-[#f6ecd7]">
              {liveScore}
            </span>
            {streak >= 2 && (
              <span
                className={`px-2 py-0.5 rounded-sm border text-[11px] ${
                  feverActive
                    ? 'bg-gradient-to-r from-amber-300 to-rose-500 border-amber-100 text-[#1a0d14]'
                    : 'bg-amber-500/20 border-amber-300/65 text-amber-200'
                }`}
              >
                {feverActive ? `FEVER ${currentMult}x` : `${streak}·${currentMult}x`}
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
                className="font-stamp px-2 py-1 rounded-sm text-[11px] bg-[#1e0a16] hover:bg-[#2c0f20] border border-[#d4a853]/35 text-[#f6ecd7] cursor-pointer"
                title="Past 7 Nights"
              >
                ARCHIVE
              </button>
              <button
                onClick={() => {
                  void telemetry.interaction({ action: 'host_open' }).catch(() => {});
                  setView('host');
                }}
                className="font-stamp px-2.5 py-1 rounded-sm text-[11px] font-bold bg-[#d4a853]/15 hover:bg-[#d4a853]/30 border border-[#d4a853]/55 text-[#f5d88e] cursor-pointer"
              >
                + HOST
              </button>
            </>
          )}
          <button
            onClick={() => {
              const next = !muted;
              clubAudio.muted = next;
              setMuted(next);
            }}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            className="px-2 py-1 rounded-sm text-xs bg-[#1e0a16] hover:bg-[#2c0f20] border border-[#d4a853]/25 cursor-pointer"
          >
            {muted ? '🔇' : '🔊'}
          </button>
        </div>
      </header>

      {/* Active Shift Rules Rail (shown during live shift only, so Briefing Clipboard stays clean!) */}
      {view === 'playing' && (
        <div className="px-3 py-1.5 bg-[#1b0814]/95 border-b border-[#d4a853]/30 flex flex-wrap items-center justify-center gap-1.5 z-10">
          {activeClub.rules.map((r) => (
            <div
              key={r.id}
              className={`px-2.5 py-1 rounded-sm text-[11px] font-extrabold border-l-2 flex items-center gap-1.5 shadow-sm ${
                r.kind === 'vip'
                  ? 'bg-amber-400/20 border-amber-300 text-amber-100'
                  : r.kind === 'ban'
                    ? 'bg-rose-950/80 border-rose-400 text-rose-100'
                    : 'bg-sky-950/75 border-sky-300 text-sky-100'
              }`}
            >
              <span className="text-xs">{r.icon}</span>
              <span className="font-stamp tracking-wide">{r.shortLabel}</span>
            </div>
          ))}
          {twistActive && (
            <div className="animate-twist-pill px-2.5 py-1 rounded-sm text-[11px] font-black border-2 border-[#f5d88e] bg-gradient-to-r from-[#881337] via-[#9f1239] to-[#7a0e25] text-[#fff8e7] flex items-center gap-1.5">
              <span>📻</span>
              <span>{activeClub.twistRule.icon}</span>
              <span className="font-stamp tracking-wide">{activeClub.twistRule.shortLabel}</span>
              <span className="font-stamp text-[8px] px-1 rounded-xs bg-[#f5d88e] text-[#1a0d14]">
                4TH
              </span>
            </div>
          )}
        </div>
      )}

      {/* MAIN CONTENT */}
      <main
        className={`relative flex-1 flex flex-col items-center px-3 overflow-y-auto ${
          view === 'playing' ? 'py-1.5' : 'pt-4 pb-3'
        }`}
      >
        {/* VIEW 1: PRE-SHIFT BOUNCER'S CLIPBOARD (COMPACT ABOVE-THE-FOLD ON MOBILE & DESKTOP) */}
        {view === 'briefing' && (
          <div className="paper-stock ink-frame relative w-full max-w-md rounded-sm text-[#1a0d14] px-4 pt-5 pb-3.5 my-auto flex flex-col gap-2">
            <BrassClipboardClip />

            {incomingChallenge && (
              <div className="font-stamp px-2.5 py-1 rounded-sm bg-[#9f1239] border border-[#f5d88e]/70 text-[#f6ecd7] text-[10px] font-bold text-center">
                CHALLENGE · BEAT u/{incomingChallenge.challenger}: {incomingChallenge.score} PTS (
                {incomingChallenge.accuracy}%)
              </div>
            )}

            {/* Club Dispatch Masthead (Compact 2-line + 1-row pill strip) */}
            <div className="text-center border-b-2 border-[#2b1620]/20 pb-2">
              <div className="font-stamp text-[10px] font-black uppercase tracking-[0.2em] text-[#8c2d19]">
                {init.mode === 'custom'
                  ? 'CUSTOM DOOR DISPATCH'
                  : `NIGHT #${activeClub.nightNumber} · ${formatDisplayDate(activeClub.date)}`}
              </div>
              <h2 className="font-marquee text-xl sm:text-2xl font-black text-[#1a0d14] leading-tight mt-0.5">
                {activeClub.clubName}
              </h2>
              <div className="mt-1 flex items-center justify-center gap-1.5 flex-wrap">
                {activeClub.votedByCommunity && (
                  <span className="font-stamp px-2 py-0.5 rounded-sm bg-emerald-900/10 border border-emerald-700/50 text-[9px] font-black text-emerald-950 uppercase">
                    🗳️ VOTED RULE
                  </span>
                )}
                <span className="font-stamp px-2 py-0.5 rounded-sm bg-[#8c6623]/15 border border-[#8c6623]/45 text-[9px] font-black text-[#4a3208] uppercase">
                  {init.crashersCount} REDDITORS IN LINE
                </span>
                {init.progress.played && (
                  <span className="font-stamp px-2 py-0.5 rounded-sm bg-[#1a0d14] text-[#f5d88e] text-[9px] font-black uppercase">
                    BEST: {init.progress.bestScore} PTS
                  </span>
                )}
              </div>
            </div>

            {/* Section 1: Tonight's 3 Active Rules (Scannable 2-Line Rows) */}
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <span className="font-stamp text-[10px] font-black uppercase tracking-[0.16em] text-[#5a424f]">
                  TONIGHT&apos;S 3 RULES
                </span>
                <span className="font-stamp text-[9px] font-bold uppercase text-[#8c2d19]">
                  CLOCK STARTS ON CLICK
                </span>
              </div>

              {activeClub.rules.map((r) => (
                <div
                  key={r.id}
                  className={`px-2.5 py-1.5 rounded-sm border-l-4 flex items-center gap-2.5 ${
                    r.kind === 'vip'
                      ? 'bg-amber-200/55 border-amber-700'
                      : r.kind === 'ban'
                        ? 'bg-rose-900/10 border-[#b91c3c]'
                        : 'bg-sky-900/10 border-sky-800'
                  }`}
                >
                  <span className="text-lg shrink-0" aria-hidden="true">
                    {r.icon}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-black tracking-wide text-[#1a0d14] leading-tight">
                        {r.shortLabel}
                      </span>
                      <span
                        className={`font-stamp text-[8px] font-black px-1.5 py-0.5 rounded-sm shrink-0 ${
                          r.kind === 'vip'
                            ? 'bg-amber-800 text-amber-100'
                            : r.kind === 'ban'
                              ? 'bg-[#b91c3c]/15 text-[#9f1239]'
                              : 'bg-sky-900/15 text-sky-950'
                        }`}
                      >
                        {r.kind === 'vip' ? 'BEATS BANS · +2s' : r.kind === 'ban' ? 'BAN' : 'PASS'}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#4a3442] leading-tight mt-0.5">{r.detail}</div>
                  </div>
                </div>
              ))}
            </div>

            {/* Section 2: Compact 3-Swipe Strip */}
            <div className="pt-1.5 border-t border-dashed border-[#2b1620]/25">
              <div className="grid grid-cols-3 gap-1.5 text-center">
                <div className="px-1.5 py-1 rounded-sm bg-rose-900/10 border border-[#b91c3c]/45">
                  <div className="font-stamp text-[10px] font-black text-[#9f1239]">← BOUNCE</div>
                  <div className="text-[9px] text-[#4a3442] leading-tight">Breaks Rule</div>
                </div>
                <div className="px-1.5 py-1 rounded-sm bg-amber-500/20 border border-amber-700/55">
                  <div className="font-stamp text-[10px] font-black text-amber-950">↑ VIP +2s</div>
                  <div className="text-[9px] text-[#4a3442] leading-tight">VIP Override</div>
                </div>
                <div className="px-1.5 py-1 rounded-sm bg-emerald-900/10 border border-emerald-700/45">
                  <div className="font-stamp text-[10px] font-black text-emerald-900">→ ADMIT</div>
                  <div className="text-[9px] text-[#4a3442] leading-tight">Clean Pass</div>
                </div>
              </div>
            </div>

            <button
              onClick={startShift}
              className="mt-0.5 w-full py-2.5 rounded-sm font-stamp font-black text-sm tracking-[0.16em] uppercase text-[#f6ecd7] bg-gradient-to-b from-[#be123c] to-[#881337] hover:brightness-110 border-2 border-[#4c0519] shadow-[0_4px_0_#4c0519,0_8px_20px_rgba(0,0,0,0.32)] active:translate-y-0.5 active:shadow-[0_2px_0_#4c0519] transition cursor-pointer"
            >
              OPEN THE ROPE (45s) →
            </button>
          </div>
        )}

        {/* VIEW 2: ACTIVE 45-SECOND SHIFT */}
        {view === 'playing' && currentGuest && (() => {
          const isBribeCard = Boolean(currentGuest.bribeOffer);
          return (
            <div
              className={`relative w-full max-w-sm my-auto flex flex-col items-center ${
                isBribeCard ? 'gap-1.5' : 'gap-2'
              }`}
            >
              {/* Instant Feedback Stamp Strip */}
              <div className="h-6 flex items-center justify-center">
                {feedback && (
                  <div
                    className={`font-stamp px-3 py-0.5 rounded-sm text-[11px] font-black tracking-wide shadow border ${
                      feedback.ok
                        ? 'bg-emerald-950/85 border-emerald-400 text-emerald-200'
                        : 'bg-rose-950/90 border-rose-400 text-rose-100'
                    }`}
                  >
                    {feedback.text} <span className="ml-1 opacity-90">{feedback.points}</span>
                  </div>
                )}
              </div>

              {/* Card Stack Container with Peeking Next Guest Slip Behind */}
              <div className="relative w-full">
                {nextGuest && (
                  <div className="pointer-events-none absolute inset-0 translate-y-2 scale-[0.96] rounded-sm bg-[#e5d3b0] border-2 border-[#8c6623]/55 opacity-80 flex items-end justify-center pb-1.5 font-stamp text-[10px] font-bold text-[#5a424f] uppercase">
                    NEXT IN LINE: {nextGuest.name}
                  </div>
                )}

                {/* Bold Walkie-Talkie 4th Rule Interruption Overlay (directly over card area) */}
                {twistBanner && (
                  <div
                    role="alert"
                    aria-live="assertive"
                    onClick={dismissTwistEarly}
                    className={`animate-twist-in absolute -inset-1 z-40 rounded-sm bg-[#12060d]/95 backdrop-blur-[2px] border-2 border-[#f5d88e] shadow-[0_0_40px_rgba(190,18,60,0.72),0_0_18px_rgba(212,168,83,0.45)] py-3 px-4 flex flex-col items-center justify-center text-center gap-1 ${
                      twistCanDismiss ? 'cursor-pointer' : ''
                    }`}
                  >
                    <span className="font-stamp px-2.5 py-0.5 rounded-sm bg-[#f5d88e] text-[#1a0d14] text-[10px] font-black uppercase tracking-[0.18em] shadow">
                      ⏸ CLOCK PAUSED
                    </span>
                    <div className="font-stamp text-[10px] font-black uppercase tracking-[0.15em] text-rose-300 mt-0.5">
                      📻 OWNER ON WALKIE-TALKIE · NEW 4TH RULE!
                    </div>
                    <div
                      className="w-12 h-12 my-1 rounded-full bg-[#f6ecd7] border-2 border-[#f5d88e] shadow-lg flex items-center justify-center text-2xl leading-none"
                      aria-hidden="true"
                    >
                      {activeClub.twistRule.icon}
                    </div>
                    <div className="font-marquee text-2xl font-black text-[#fff8e7] tracking-wider leading-none drop-shadow-[0_2px_8px_rgba(190,18,60,0.6)]">
                      {activeClub.twistRule.shortLabel}!
                    </div>
                    <div className="text-xs font-semibold text-[#f6ecd7]/90 max-w-[260px] leading-snug">
                      {activeClub.twistRule.detail}
                    </div>
                    <div className="mt-1 w-40 h-1 rounded-full bg-[#360f23] overflow-hidden border border-[#d4a853]/40">
                      <div className="h-full bg-gradient-to-r from-[#be123c] via-[#f5d88e] to-[#be123c] animate-twist-bar" />
                    </div>
                    {twistCanDismiss && (
                      <div className="font-stamp text-[9px] text-[#f5d88e]/75 uppercase tracking-wider mt-0.5">
                        Tap to resume
                      </div>
                    )}
                  </div>
                )}

                {/* Active Swipeable Guest Dossier Card */}
                <div
                  onPointerDown={onCardPointerDown}
                  onPointerMove={onCardPointerMove}
                  onPointerUp={onCardPointerUp}
                  onPointerCancel={onCardPointerCancel}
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
                  className={`paper-stock ink-frame relative z-10 w-full rounded-sm text-[#1a0d14] cursor-grab active:cursor-grabbing touch-none ${
                    isBribeCard ? 'px-3.5 py-2.5' : 'px-4 py-3'
                  } ${feverActive ? 'animate-fever' : ''} ${shaking ? 'animate-shake' : ''}`}
                >
                  {/* Tactile Rubber-Stamp Overlay (flying or dragging) */}
                  {(flyingOut || dragIntent) && (
                    <div
                      className={`animate-stamp-pop rubber-stamp font-stamp absolute top-5 left-1/2 -translate-x-1/2 z-20 px-4 py-1 rounded-sm font-black text-xl tracking-[0.18em] uppercase pointer-events-none ${
                        (flyingOut?.tone ?? dragIntent) === 'admit'
                          ? 'border-emerald-700 text-emerald-800 bg-[#f6ecd7]/95'
                          : (flyingOut?.tone ?? dragIntent) === 'bounce'
                            ? 'border-[#b91c3c] text-[#9f1239] bg-[#f6ecd7]/95'
                            : (flyingOut?.tone ?? dragIntent) === 'bribe'
                              ? 'border-emerald-800 text-emerald-900 bg-amber-100/95'
                              : (flyingOut?.tone ?? dragIntent) === 'busted'
                                ? 'border-red-800 text-red-900 bg-red-100/95'
                                : 'border-amber-700 text-amber-800 bg-amber-50/95'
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
                    <div className="mb-1.5 px-2.5 py-0.5 rounded-sm bg-[#ff4500]/12 border border-[#ff4500]/45 flex items-center justify-center gap-1.5 font-stamp text-[10px] font-black text-[#9a3412] uppercase">
                      {currentGuest.redditorSnoovatar ? (
                        <img
                          src={currentGuest.redditorSnoovatar}
                          alt=""
                          className="w-4 h-4 rounded-full object-cover"
                        />
                      ) : (
                        <span>🎭</span>
                      )}
                      <span>REDDITOR IN LINE · {currentGuest.redditorHandle}</span>
                    </div>
                  )}

                  {/* Top row: Guest Name + Perforated Pass Ticket Stub */}
                  <div
                    className={`flex items-start justify-between gap-2 border-b border-dashed border-[#2b1620]/25 ${
                      isBribeCard ? 'pb-1.5' : 'pb-2'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="font-stamp text-[10px] font-bold uppercase tracking-wider text-[#6e5260]">
                        GUEST #{String(guestIdx + 1).padStart(2, '0')} · {currentGuest.species}
                      </div>
                      <div className="font-marquee text-lg font-black text-[#1a0d14] leading-tight truncate">
                        {currentGuest.name}
                      </div>
                    </div>

                    {/* Perforated Ticket Stub Pass Badge */}
                    <div
                      className={`ticket-stub rounded-sm border text-right shadow-sm shrink-0 ${
                        isBribeCard ? 'px-2.5 py-1' : 'px-3 py-1.5'
                      } ${
                        currentGuest.passTier === 'gold'
                          ? 'bg-gradient-to-br from-amber-200 via-yellow-300 to-amber-400 border-amber-700 text-amber-950'
                          : currentGuest.passTier === 'silver'
                            ? 'bg-gradient-to-br from-slate-100 via-slate-200 to-slate-300 border-slate-600 text-slate-900'
                            : 'bg-[#efe1c1] border-dashed border-stone-600 text-stone-800'
                      }`}
                    >
                      <div className="font-stamp text-[8px] font-black uppercase tracking-widest opacity-80">
                        {currentGuest.passTier} PASS
                      </div>
                      <div className="font-stamp text-base font-black leading-none mt-0.5">
                        #{currentGuest.passNumber}
                      </div>
                      <div
                        className={`font-stamp text-[9px] font-black mt-0.5 ${
                          currentGuest.passYear === 2025 ? 'text-[#b91c3c]' : 'text-emerald-900'
                        }`}
                      >
                        {currentGuest.passYear === 2025 ? 'EXP 2025' : 'VALID 2026'}
                      </div>
                    </div>
                  </div>

                  {/* Character Portrait */}
                  <div className={`flex justify-center ${isBribeCard ? 'my-0.5' : 'my-1'}`}>
                    <GuestAvatar guest={currentGuest} size={isBribeCard ? 88 : 112} />
                  </div>

                  {/* Door Dialogue Slip */}
                  <div
                    className={`mt-1 rounded-sm bg-[#ede0c3] border-l-2 border-[#8c6623] text-center font-semibold italic text-[#36202b] leading-snug ${
                      isBribeCard ? 'px-2.5 py-1 text-[11px]' : 'px-3 py-1.5 text-xs'
                    }`}
                  >
                    &ldquo;{currentGuest.quote}&rdquo;
                  </div>

                  {/* Shady Bribe Offer Strip (Compact high-risk / high-reward gamble!) */}
                  {currentGuest.bribeOffer && (
                    <button
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={() => handleDecision('bribe')}
                      disabled={twistBanner}
                      className="mt-1.5 w-full py-1.5 px-2.5 rounded-sm font-stamp font-black text-[11px] leading-tight bg-gradient-to-r from-emerald-700 via-emerald-600 to-emerald-700 hover:brightness-110 text-[#f6ecd7] border-2 border-amber-300/85 shadow cursor-pointer flex items-center justify-center gap-1.5"
                    >
                      <span>💵 TAKE BRIBE (+{currentGuest.bribeOffer})</span>
                      <span className="text-[9px] text-amber-200 uppercase">· RISK INSPECTOR!</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Tactile Brass-Trimmed Bouncer Stampers */}
              <div
                className={`w-full grid grid-cols-3 gap-2 transition-opacity ${
                  twistBanner ? 'opacity-45 pointer-events-none' : ''
                }`}
              >
                <button
                  disabled={twistBanner}
                  onClick={() => handleDecision('bounce')}
                  className="py-2.5 rounded-sm font-stamp font-black text-xs bg-gradient-to-b from-[#be123c] to-[#881337] hover:brightness-110 text-[#f6ecd7] border border-rose-300/40 shadow-[0_4px_0_#4c0519] active:translate-y-0.5 active:shadow-[0_1px_0_#4c0519] transition cursor-pointer flex flex-col items-center leading-tight"
                >
                  <span>← BOUNCE</span>
                  <span className="text-[9px] opacity-75 font-normal mt-0.5">DENY</span>
                </button>
                <button
                  disabled={twistBanner}
                  onClick={() => handleDecision('vip')}
                  className="py-2.5 rounded-sm font-stamp font-black text-xs bg-gradient-to-b from-[#f7e1a0] via-[#d4a853] to-[#b58732] hover:brightness-110 text-[#1a0d14] border border-amber-100/70 shadow-[0_4px_0_#66450d] active:translate-y-0.5 active:shadow-[0_1px_0_#66450d] transition cursor-pointer flex flex-col items-center leading-tight"
                >
                  <span>↑ VIP ★</span>
                  <span className="text-[9px] opacity-80 font-bold mt-0.5">+2 SEC</span>
                </button>
                <button
                  disabled={twistBanner}
                  onClick={() => handleDecision('admit')}
                  className="py-2.5 rounded-sm font-stamp font-black text-xs bg-gradient-to-b from-emerald-600 to-emerald-800 hover:brightness-110 text-[#f6ecd7] border border-emerald-300/40 shadow-[0_4px_0_#064e3b] active:translate-y-0.5 active:shadow-[0_1px_0_#064e3b] transition cursor-pointer flex flex-col items-center leading-tight"
                >
                  <span>ADMIT →</span>
                  <span className="text-[9px] opacity-75 font-normal mt-0.5">ALLOW</span>
                </button>
              </div>
            </div>
          );
        })()}

        {/* VIEW 3: SHIFT DEBRIEF & LEADERBOARD */}
        {view === 'debrief' && shiftResult && (
          <div className="paper-stock ink-frame relative w-full max-w-md rounded-sm text-[#1a0d14] px-5 pt-6 pb-4 my-auto flex flex-col gap-2.5">
            <BrassClipboardClip />
            {/* Hero Score & Essentials */}
            <div className="text-center border-b-2 border-dashed border-[#2b1620]/25 pb-2.5">
              <div className="font-stamp text-[10px] font-black uppercase tracking-[0.2em] text-[#9f1239]">
                SHIFT REPORT · {activeClub.clubName}
              </div>
              <div className="font-marquee text-3xl font-black text-[#1a0d14] mt-0.5 leading-tight">
                {shiftResult.score} pts
              </div>
              <div className="text-xs font-semibold text-[#5c4352] mt-0.5">
                {shiftResult.guestsHandled} Guests • {shiftResult.accuracy}% Acc • 🔥{' '}
                {shiftResult.maxStreak}x • ⭐ {shiftResult.vipsSpotted} VIPs
                {shiftResult.bribesWon > 0 ? ` • 💵 ${shiftResult.bribesWon}` : ''}
                {shiftResult.bribesBusted > 0 ? ` • 🚨 ${shiftResult.bribesBusted}` : ''}
              </div>
              {shiftResult.stamps.length > 0 && (() => {
                const hasMiss = shiftResult.stamps.includes('miss');
                const hasBusted = shiftResult.stamps.includes('busted');
                const selectedEntry =
                  selectedStampIdx !== null ? decisionLog[selectedStampIdx] : undefined;
                const shortQuote =
                  selectedEntry && selectedEntry.quote.length > 34
                    ? `${selectedEntry.quote.slice(0, 33)}…`
                    : selectedEntry?.quote;
                return (
                  <div className="mt-2 flex flex-col items-center gap-1">
                    <div className="flex flex-wrap items-center justify-center gap-1">
                      {shiftResult.stamps.map((s, idx) => {
                        const isWrong = s === 'miss' || s === 'busted';
                        const isSelected = selectedStampIdx === idx;
                        const logItem = decisionLog[idx];
                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() =>
                              setSelectedStampIdx((cur) => (cur === idx ? null : idx))
                            }
                            aria-pressed={isSelected}
                            aria-label={
                              logItem
                                ? `Guest #${idx + 1} ${logItem.guestName}: ${s}`
                                : `Guest #${idx + 1}: ${s}`
                            }
                            title={
                              logItem ? `#${idx + 1} ${logItem.guestName}` : `Guest #${idx + 1}`
                            }
                            className={`w-6 h-6 rounded-xs flex items-center justify-center text-xs leading-none transition cursor-pointer ${
                              isSelected
                                ? 'ring-2 ring-[#1a0d14] bg-amber-200/90 scale-110 shadow-sm'
                                : isWrong
                                  ? 'ring-1 ring-[#b91c3c]/80 bg-rose-200/75 hover:bg-rose-200'
                                  : 'hover:bg-[#e5d3b0]/90'
                            }`}
                          >
                            {STAMP_EMOJI[s]}
                          </button>
                        );
                      })}
                    </div>
                    <div className="text-[10px] font-medium text-[#6e5260]">
                      {hasMiss && hasBusted
                        ? 'Tap any ❌ or 🚨 (or stamp) to see what you missed'
                        : hasMiss
                          ? 'Tap any ❌ (or stamp) to see what you missed'
                          : hasBusted
                            ? 'Tap any 🚨 (or stamp) to see what you missed'
                            : 'Tap any stamp to inspect your calls'}
                    </div>
                    {selectedEntry && (
                      <div
                        className={`mt-0.5 w-full px-2.5 py-1.5 rounded-sm border text-[11px] leading-snug text-left ${
                          selectedEntry.stamp === 'miss' || selectedEntry.stamp === 'busted'
                            ? 'bg-rose-100/95 border-rose-400/90 text-rose-950'
                            : selectedEntry.stamp === 'vip' || selectedEntry.stamp === 'bribe'
                              ? 'bg-amber-100/95 border-amber-400/90 text-amber-950'
                              : 'bg-emerald-50/95 border-emerald-400/80 text-emerald-950'
                        }`}
                      >
                        <span className="font-black">
                          {STAMP_EMOJI[selectedEntry.stamp]} #{selectedEntry.index + 1}{' '}
                          {selectedEntry.guestName}
                        </span>{' '}
                        <span className="italic opacity-80">(&ldquo;{shortQuote}&rdquo;)</span>
                        <span> — {formatStampCallout(selectedEntry)}</span>
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>

            {incomingChallenge && (
              <div className="px-3 py-1.5 rounded-sm bg-[#f3e7ce] border border-[#d4a853] flex items-center justify-between text-xs font-bold">
                <span>⚔️ vs u/{incomingChallenge.challenger} ({incomingChallenge.score} pts)</span>
                <span className={challengeDiff >= 0 ? 'text-emerald-700 font-black' : 'text-rose-700 font-black'}>
                  {challengeDiff >= 0 ? `+${challengeDiff} Ahead!` : `${challengeDiff} pts`}
                </span>
              </div>
            )}

            {/* Crowd Highlights (Compact Single-Row Grid when both present) */}
            {(init.hardestGuest || init.bribeStat) && (
              <div
                className={`grid gap-1 ${
                  init.hardestGuest && init.bribeStat ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'
                }`}
              >
                {init.hardestGuest && (
                  <div className="px-2 py-1 rounded-sm bg-rose-100/90 border border-rose-300/80 text-[10px] text-rose-950 font-semibold text-center leading-snug">
                    🎭 <b>{init.hardestGuest.name}</b> fooled <b>{init.hardestGuest.failPct}%</b>
                  </div>
                )}
                {init.bribeStat && (
                  <div className="px-2 py-1 rounded-sm bg-amber-100/90 border border-amber-300/80 text-[10px] text-amber-950 font-semibold text-center leading-snug">
                    💵 <b>{init.bribeStat.tookPct}%</b> took bribe (
                    {init.bribeStat.outcome === 'cash' ? '💰 Paid' : '🚨 Busted'})
                  </div>
                )}
              </div>
            )}

            {/* Primary Actions (Clean 2-Row Focus) */}
            <div className="flex flex-col gap-1.5">
              <div className="flex gap-2">
                <button
                  onClick={startShift}
                  className="flex-1 py-2.5 rounded-sm font-stamp font-black text-xs text-[#f6ecd7] bg-gradient-to-b from-[#be123c] to-[#881337] hover:brightness-110 border border-[#4c0519] shadow-[0_3px_0_#4c0519] active:translate-y-0.5 cursor-pointer"
                >
                  ↺ RUN IT BACK (BEST {Math.max(init.progress.bestScore, shiftResult.score)})
                </button>
                <button
                  disabled={sharing || postedComment}
                  onClick={() => void handleShareComment()}
                  className={`px-3 py-2.5 rounded-sm font-stamp font-black text-[11px] cursor-pointer shrink-0 ${
                    postedComment
                      ? 'bg-emerald-700 text-white cursor-default'
                      : 'bg-[#180914] text-[#f6d58e] hover:bg-[#2a0f22]'
                  }`}
                >
                  {sharing ? '...' : postedComment ? '✅ POSTED' : '💬 POST CARD'}
                </button>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  onClick={() => void handleChallengeFriend()}
                  className="py-1.5 rounded-sm text-[11px] font-black bg-[#d4a853] hover:brightness-105 text-[#180914] cursor-pointer"
                >
                  📲 Challenge
                </button>
                <button
                  onClick={() => void copyToClipboard(buildShiftCard(), 'Shift report copied!')}
                  className="py-1.5 rounded-sm text-[11px] font-black bg-[#e8d9b8] text-[#180914] border border-[#d4a853]/80 cursor-pointer"
                >
                  📋 Copy
                </button>
                <button
                  onClick={() => setView('briefing')}
                  className="py-1.5 rounded-sm font-stamp font-black text-[10px] text-[#1a0d14] bg-[#e8d9b8] hover:bg-[#dfc99b] border border-[#8c6623]/60 cursor-pointer"
                  title="Review Tonight's Rules Clipboard"
                >
                  RULES
                </button>
              </div>
            </div>

            {/* Clean 2-Tab Drawer: Vote & Cameo vs. Leaderboard */}
            <div className="pt-1 border-t border-[#d4a853]/40 flex flex-col gap-2">
              <div className="grid grid-cols-2 gap-1 p-0.5 rounded-sm bg-[#e8d9b8]/80 border border-[#d4a853]/50">
                <button
                  onClick={() => setDebriefTab('community')}
                  className={`py-1 rounded-sm font-stamp text-[10px] font-black uppercase transition cursor-pointer ${
                    debriefTab === 'community'
                      ? 'bg-[#180914] text-[#f6d58e] shadow-sm'
                      : 'text-[#5c4352] hover:text-[#1a0d14]'
                  }`}
                >
                  🗳️ Vote &amp; Cameo
                </button>
                <button
                  onClick={() => setDebriefTab('leaderboard')}
                  className={`py-1 rounded-sm font-stamp text-[10px] font-black uppercase transition cursor-pointer ${
                    debriefTab === 'leaderboard'
                      ? 'bg-[#180914] text-[#f6d58e] shadow-sm'
                      : 'text-[#5c4352] hover:text-[#1a0d14]'
                  }`}
                >
                  🏆 Top Bouncers
                </button>
              </div>

              {debriefTab === 'community' ? (
                <div className="flex flex-col gap-2">
                  {/* Vote Tomorrow's House Rule */}
                  <div className="rounded-sm bg-[#f3e7ce] border border-[#d4a853]/60 p-2.5 flex flex-col gap-1.5">
                    <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-[#9a3412]">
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
                            className={`relative overflow-hidden px-2.5 py-1.5 rounded-sm text-xs font-bold border text-left flex items-center justify-between cursor-pointer ${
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

                  <button
                    onClick={() => setView('crash')}
                    className="w-full py-2 rounded-sm font-black text-xs bg-gradient-to-r from-[#ff4500] to-[#d97706] text-white border-b-2 border-[#9a3412] cursor-pointer shadow-sm"
                  >
                    {init.myCrasher
                      ? `🎭 In Line as u/${init.myCrasher.username} • Fooled ${init.myCrasher.fooledCount}/${init.myCrasher.seenCount}`
                      : '🎭 Sneak In As a Guest (Trick Next Bouncer!)'}
                  </button>

                  <button
                    disabled={subscribed || subscribing}
                    onClick={() => void handleSubscribeSubreddit()}
                    className={`w-full py-2 rounded-sm font-stamp font-black text-[11px] uppercase tracking-wide border transition ${
                      subscribed
                        ? 'bg-emerald-100 border-emerald-600 text-emerald-900 cursor-default'
                        : 'bg-[#180914] border-[#d4a853] text-[#f6d58e] hover:bg-[#2a0f22] cursor-pointer'
                    }`}
                  >
                    {subscribed
                      ? `✅ Joined r/${init.subredditName ?? 'velvetrope'}`
                      : subscribing
                        ? 'Joining...'
                        : `🔔 Join r/${init.subredditName ?? 'velvetrope'} — Nightly Shifts`}
                  </button>
                </div>
              ) : (
                <div className="flex flex-col gap-1.5">
                  {init.leaderboard.slice(0, 5).map((entry) => (
                    <div
                      key={entry.username}
                      className={`flex items-center justify-between px-3 py-1.5 rounded-sm text-xs border ${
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
              )}
            </div>

            <div className="flex items-center justify-center pt-1.5 border-t border-[#d4a853]/40 text-[11px] font-bold text-[#5c4352]">
              <span>⏳ Next night in {nextNightIn}</span>
            </div>
          </div>
        )}

        {/* VIEW 4: PAST 7 NIGHTS ARCHIVE */}
        {view === 'archive' && (
          <div className="paper-stock ink-frame relative w-full max-w-sm rounded-sm text-[#1a0d14] px-5 pt-6 pb-4 my-auto flex flex-col gap-3">
            <BrassClipboardClip />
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
          <div className="paper-stock ink-frame relative w-full max-w-md rounded-sm text-[#1a0d14] px-4 pt-6 pb-4 my-auto flex flex-col gap-2.5">
            <BrassClipboardClip />
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-black">🎭 Sneak In As a Guest</h2>
                <p className="text-[11px] text-[#5c4352]">
                  Disguise u/{init.username} — the next bouncer in line will have to judge you!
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

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[11px] font-bold">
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
                Shirt Color
                <select
                  value={crashShirt}
                  onChange={(e) => setCrashShirt(e.target.value as ShirtColor)}
                  className="px-2 py-1 rounded-lg bg-white border border-[#d4a853]"
                >
                  {(['crimson', 'emerald', 'cobalt', 'gold', 'violet'] as ShirtColor[]).map((c) => (
                    <option key={c} value={c}>
                      {c === 'emerald' ? 'emerald (green)' : c}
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
                  value={crashPassInput}
                  onChange={(e) => setCrashPassInput(e.target.value)}
                  onBlur={() => setCrashPassInput(String(clampPassNumber(crashPassInput)))}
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
              <label className="flex flex-col gap-0.5">
                Pass Tier
                <select
                  value={crashPassTier}
                  onChange={(e) => setCrashPassTier(e.target.value as PassTier)}
                  className="px-2 py-1 rounded-lg bg-white border border-[#d4a853]"
                >
                  <option value="gold">Gold</option>
                  <option value="silver">Silver</option>
                  <option value="paper">Paper</option>
                </select>
              </label>
            </div>

            <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
              <label className="flex items-center gap-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={crashMustache}
                  onChange={(e) => setCrashMustache(e.target.checked)}
                />
                Mustache
              </label>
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
              {crashing ? 'Sneaking into line...' : '🎭 Sneak Into Tonight’s Queue →'}
            </button>
          </div>
        )}

        {/* VIEW 5: HOST A CUSTOM CLUB NIGHT (UGC) */}
        {view === 'host' && (
          <div className="paper-stock ink-frame relative w-full max-w-md rounded-sm text-[#1a0d14] px-5 pt-6 pb-4 my-auto flex flex-col gap-3">
            <BrassClipboardClip />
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
                    {r.shortLabel.startsWith(r.icon) ? r.shortLabel : `${r.icon} ${r.shortLabel}`} — {r.detail}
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
        <footer className="px-4 py-1.5 bg-[#0f050b]/95 border-t border-[#d4a853]/30 flex items-center justify-between font-stamp text-[10px] text-[#f5d88e]/80 uppercase">
          <span>PROCESSED: {decisions.length}</span>
          <span>← BOUNCE · ↑ VIP +2s · → ADMIT</span>
        </footer>
      )}

      {toast && (
        <div className="fixed top-14 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-sm bg-[#12060d] border border-[#d4a853] font-stamp text-xs font-bold text-[#f5d88e] shadow-xl">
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
