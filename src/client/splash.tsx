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
import { GuestAvatar } from './GuestAvatar';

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
    <div className="relative w-full h-full min-h-[360px] bg-gradient-to-b from-[#250c1e] via-[#180914] to-[#0d050b] overflow-hidden flex flex-col justify-between p-4 text-[#fdf6e3]">
      {/* Art-Deco Gold Corner Frame */}
      <div className="pointer-events-none absolute inset-2.5 border border-[#d4a853]/35 rounded-xl" />

      {/* Top Marquee Badge */}
      <div className="relative z-10 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black tracking-widest uppercase bg-[#d4a853]/20 border border-[#d4a853]/60 text-[#f6d58e]">
            {init?.mode === 'custom'
              ? '🎟️ Custom Club'
              : `✦ Night #${club.nightNumber} • ${formatDisplayDate(club.date)}`}
          </span>
          {club.votedByCommunity && (
            <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-500/25 border border-emerald-300/60 text-emerald-200">
              🗳️ Voted Rule
            </span>
          )}
        </div>
        {init && init.streak > 0 && (
          <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#ff2e63]/25 border border-[#ff2e63]/60 text-rose-200 shrink-0">
            🔥 {init.streak}d Streak
          </span>
        )}
      </div>

      {/* Incoming Friend Challenge Pill */}
      {incomingChallenge && (
        <div className="relative z-10 flex justify-center mt-1">
          <div className="px-3.5 py-1 rounded-full bg-[#be123c] border border-[#f6d58e]/70 text-[11px] font-black text-[#fdf6e3] shadow-lg">
            ⚔️ Beat u/{incomingChallenge.challenger}: {incomingChallenge.score} pts ({incomingChallenge.accuracy}%)
          </div>
        </div>
      )}

      {/* Center Stage: Marquee + Sample Guest + Tonight's 3 Rules */}
      <div className="relative z-10 flex flex-col sm:flex-row items-center justify-center gap-4 my-2">
        <div className="flex flex-col items-center">
          <div className="bg-[#fdf6e3] rounded-2xl p-2 border-2 border-[#d4a853] shadow-[0_0_28px_rgba(212,168,83,0.28)]">
            <GuestAvatar guest={sampleGuest} size={110} />
          </div>
          <span className="mt-1.5 text-[11px] italic text-[#f6d58e]/90">
            &ldquo;{sampleGuest.quote}&rdquo;
          </span>
        </div>

        <div className="flex flex-col items-center sm:items-start text-center sm:text-left max-w-xs">
          <h1 className="text-2xl sm:text-3xl font-black tracking-[0.14em] text-[#f6d58e] drop-shadow-[0_2px_12px_rgba(255,46,99,0.45)]">
            VELVET ROPE
          </h1>
          <div className="text-xs font-semibold text-rose-200/90 mb-2">{club.clubName}</div>

          {/* Tonight's 3 Rules Mini Clipboard */}
          <div className="w-full flex flex-wrap sm:flex-col gap-1.5 justify-center">
            {club.rules.map((r) => (
              <div
                key={r.id}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border flex items-center gap-1.5 ${
                  r.kind === 'vip'
                    ? 'bg-amber-400/20 border-amber-300/60 text-amber-200'
                    : 'bg-white/10 border-white/15 text-[#fdf6e3]'
                }`}
              >
                <span>{r.icon}</span>
                <span>{r.shortLabel}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom Velvet Rope Divider + CTA */}
      <div className="relative z-10 flex flex-col items-center gap-1.5">
        <div className="w-full h-1.5 rounded-full bg-gradient-to-r from-[#d4a853] via-[#ff2e63] to-[#d4a853] opacity-80" />
        <button
          onClick={(e) => {
            void telemetry
              .interaction({
                action: 'cta_click',
                actionDetails: init?.mode === 'custom' ? 'custom_shift' : 'daily_shift',
              })
              .catch(() => {});
            try {
              void requestExpandedMode(e.nativeEvent, 'game');
            } catch {
              window.location.href = '/game.html';
            }
          }}
          className="px-8 py-2.5 rounded-full font-black text-sm tracking-wider uppercase text-[#180914] bg-gradient-to-r from-[#f6d58e] via-[#d4a853] to-[#f6d58e] hover:brightness-110 shadow-[0_0_24px_rgba(212,168,83,0.5)] active:scale-95 transition cursor-pointer"
        >
          {init?.progress.played
            ? `BEAT YOUR SHIFT (${init.progress.bestScore} pts) →`
            : 'TAKE THE DOOR (45s) →'}
        </button>
        <div className="text-[10px] font-semibold text-[#f6d58e]/80 tracking-wide">
          🎭 Real Redditors in Line • 📻 Mid-Shift Twist • 💵 Shady Bribes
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
