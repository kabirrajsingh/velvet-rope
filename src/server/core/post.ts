import { context, reddit, redis } from '@devvit/web/server';
import { getDailyClubNight, getTodayUTC } from '../../shared/gameLogic';
import type { CustomClubDef } from '../../shared/types';

export const createDailyClubPost = async (dateStr?: string) => {
  const date = dateStr ?? getTodayUTC();
  const night = getDailyClubNight(date);

  const post = await reddit.submitCustomPost({
    title: `🕶️ VELVET ROPE — Night #${night.nightNumber}: ${night.clubName} (${date})`,
    postData: {
      mode: 'daily',
      date,
      nightNumber: night.nightNumber,
      clubName: night.clubName,
    },
  });

  await redis.set(`post:${post.id}:meta`, JSON.stringify({ mode: 'daily', date }));
  return post;
};

export const createCustomClubPost = async (club: CustomClubDef) => {
  const post = await reddit.submitCustomPost({
    title: `🎟️ VELVET ROPE Custom Night: "${club.clubName}" hosted by u/${club.creator}`,
    runAs: 'USER',
    userGeneratedContent: {
      text: `${club.clubName} — ${club.rules.map((r) => r.shortLabel).join(' • ')}`,
    },
    postData: {
      mode: 'custom',
      customClubId: club.id,
      creator: club.creator,
    },
  });

  await Promise.all([
    redis.set(`custom:${club.id}`, JSON.stringify(club)),
    redis.set(`post:${post.id}:meta`, JSON.stringify({ mode: 'custom', customClubId: club.id })),
  ]);

  return {
    post,
    postUrl: `https://reddit.com/r/${context.subredditName}/comments/${post.id}`,
  };
};
