import './index.css';

import { telemetry } from '@devvit/analytics/client/reddit';
import { getShareData, requestExpandedMode } from '@devvit/web/client';
import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  BAN_RULES,
  formatDisplayDate,
  getDailyClubNight,
  getTodayUTC,
  getTomorrowRuleCandidates,
  getTomorrowUTC,
  injectLineCrashers,
  SEEDED_CRASHERS,
} from '../shared/gameLogic';
import { type ClubChallengePayload, parseClubChallenge } from '../shared/shareChallenge';
import type { InitClubPayload } from '../shared/types';
import { VelvetRopeDivider } from './ClubDecor';
import { GuestAvatar } from './GuestAvatar';

const RULE_TAG: Record<'ban' | 'pass' | 'vip', string> = {
  ban: 'BAN',
  pass: 'PASS',
  vip: 'VIP',
};

export const Splash = () => {
  const [init, setInit] = useState<InitClubPayload | null>(null);
  const [incomingChallenge] = useState<ClubChallengePayload | null>(() => {
    try {
      return parseClubChallenge(getShareData());
    } catch {
      return null;
    }
  });

  useEffect(() => {
    void telemetry.appReady().catch(() => {});
    let active = true;
    fetch('/api/init')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('no api'))))
      .then((data: InitClubPayload) => {
        if (active) setInit(data);
      })
      .catch(() => {
        if (!active) return;
        const today = getTodayUTC();
        const tomorrow = getTomorrowUTC(today);
        const candidates = getTomorrowRuleCandidates(tomorrow);
        setInit({
          postId: 'local',
          mode: 'daily',
          username: 'bouncer',
          streak: 0,
          bestStreak: 0,
          night: injectLineCrashers(getDailyClubNight(today), SEEDED_CRASHERS),
          progress: {
            played: false,
            shifts: 0,
            bestScore: 0,
            bestAccuracy: 0,
            bestStreak: 0,
            bestGuests: 0,
          },
          leaderboard: [],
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
          recentDates: [today],
        });
      });
    return () => {
      active = false;
    };
  }, []);

  const club =
    init?.mode === 'custom' && init.customClub
      ? init.customClub
      : (init?.night ?? getDailyClubNight(getTodayUTC()));
  const sampleGuest = club.guests[0]!;

  return (
    <div className="speakeasy-bg relative w-full h-full min-h-[360px] overflow-hidden flex flex-col justify-between p-4 text-[#f6ecd7]">
      {/* Art-Deco Double Brass Frame */}
      <div className="pointer-events-none absolute inset-2.5 border border-[#d4a853]/40" />
      <div className="pointer-events-none absolute inset-3.5 border border-[#d4a853]/15" />

      {/* Top Marquee Metadata Row */}
      <div className="relative z-10 flex items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="font-stamp px-2 py-0.5 text-[10px] font-bold uppercase bg-[#240a18] border border-[#d4a853]/60 text-[#f5d88e]">
            {init?.mode === 'custom'
              ? 'CUSTOM NIGHT'
              : `NIGHT #${club.nightNumber} · ${formatDisplayDate(club.date)}`}
          </span>
          {club.votedByCommunity && (
            <span className="font-stamp px-2 py-0.5 text-[10px] font-bold uppercase bg-emerald-950/80 border border-emerald-400/60 text-emerald-200">
              VOTED RULE
            </span>
          )}
        </div>
        {init && init.streak > 0 && (
          <span className="font-stamp px-2 py-0.5 text-[10px] font-bold bg-[#7a0e25] border border-[#f5d88e]/60 text-[#f6ecd7] shrink-0">
            {init.streak}D STREAK
          </span>
        )}
      </div>

      {/* Incoming Friend Challenge Strip */}
      {incomingChallenge && (
        <div className="relative z-10 flex justify-center mt-1">
          <div className="font-stamp px-3 py-0.5 bg-[#9f1239] border border-[#f5d88e]/80 text-[10px] font-bold text-[#f6ecd7] shadow-md">
            CHALLENGE · BEAT u/{incomingChallenge.challenger}: {incomingChallenge.score} PTS (
            {incomingChallenge.accuracy}%)
          </div>
        </div>
      )}

      {/* Center Stage: Stamped Guest Card + Speakeasy Marquee & Tonight's 3 Rules */}
      <div className="relative z-10 flex flex-col sm:flex-row items-center justify-center gap-4 my-1.5">
        <div className="flex flex-col items-center">
          <div className="paper-stock ink-frame relative rounded-sm p-2.5 -rotate-2">
            <div className="font-stamp text-[8px] font-black uppercase tracking-widest text-[#7c5c6e] text-center mb-0.5">
              LINEUP #{sampleGuest.passNumber}
            </div>
            <GuestAvatar guest={sampleGuest} size={102} />
          </div>
          <span className="mt-2 text-[11px] italic text-[#f5d88e]/85 max-w-[180px] text-center leading-tight">
            &ldquo;{sampleGuest.quote}&rdquo;
          </span>
        </div>

        <div className="flex flex-col items-center sm:items-start text-center sm:text-left max-w-xs">
          <div className="font-stamp text-[9px] uppercase tracking-[0.28em] text-[#d4a853]">
            MIDNIGHT DOOR DUTY
          </div>
          <h1 className="font-marquee text-2xl sm:text-3xl font-black text-[#f5d88e] leading-none mt-0.5 drop-shadow-[0_2px_10px_rgba(185,28,60,0.45)]">
            VELVET ROPE
          </h1>
          <div className="text-xs font-semibold text-rose-200/90 mt-0.5 mb-2.5 italic">
            {club.clubName}
          </div>

          {/* Tonight's 3 Rules Mini Door List */}
          <div className="w-full flex flex-col gap-1">
            {club.rules.map((r) => (
              <div
                key={r.id}
                className={`px-2.5 py-1 text-[11px] font-bold border-l-2 flex items-center justify-between gap-2 ${
                  r.kind === 'vip'
                    ? 'bg-amber-400/15 border-amber-300 text-amber-100'
                    : r.kind === 'ban'
                      ? 'bg-rose-950/65 border-rose-400 text-rose-100'
                      : 'bg-[#210d19]/80 border-[#d4a853]/70 text-[#f6ecd7]'
                }`}
              >
                <span className="flex items-center gap-1.5">
                  <span>{r.icon}</span>
                  <span>{r.shortLabel}</span>
                </span>
                <span className="font-stamp text-[9px] opacity-75">{RULE_TAG[r.kind]}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom Draped Velvet Rope + Brass Plate CTA */}
      <div className="relative z-10 flex flex-col items-center gap-1.5">
        <VelvetRopeDivider className="max-w-sm" />
        <button
          onClick={(e) => {
            void telemetry
              .interaction({
                action: 'cta_click',
                actionDetails: init?.mode === 'custom' ? 'custom_shift' : 'daily_shift',
              })
              .catch(() => {});
            try {
              void Promise.resolve(requestExpandedMode(e.nativeEvent, 'game')).catch(() => {
                window.location.href = '/game.html';
              });
            } catch {
              window.location.href = '/game.html';
            }
          }}
          className="px-8 py-2.5 rounded-sm font-stamp font-black text-xs sm:text-sm uppercase text-[#1a0d14] bg-gradient-to-b from-[#f7e1a0] via-[#d4a853] to-[#b58732] hover:brightness-110 border border-[#fef3c7]/70 shadow-[0_6px_22px_rgba(212,168,83,0.42)] active:translate-y-0.5 transition cursor-pointer"
        >
          {init?.progress.played
            ? `BEAT YOUR SHIFT (${init.progress.bestScore} PTS) →`
            : 'OPEN CLIPBOARD & PLAY (45s) →'}
        </button>
        <div className="font-stamp text-[9px] text-[#f5d88e]/70 uppercase tracking-[0.16em]">
          RULES BRIEF · 45s SHIFT · MID-SHIFT TWIST
        </div>
      </div>
    </div>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Splash />
  </StrictMode>
);
