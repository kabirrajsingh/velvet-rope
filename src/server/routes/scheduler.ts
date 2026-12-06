import { Hono } from 'hono';
import { reddit, redis } from '@devvit/web/server';
import { getTodayUTC } from '../../shared/gameLogic';
import { createDailyClubPost } from '../core/post';

export const scheduler = new Hono();

scheduler.post('/daily-post', async (c) => {
  try {
    const today = getTodayUTC();
    const lockKey = `scheduler:posted:${today}`;
    const existing = await redis.get(lockKey);
    if (existing) {
      return c.json({ status: 'ok', postId: existing, date: today, skipped: true });
    }
    const post = await createDailyClubPost(today);
    await redis.set(lockKey, post.id);
    try {
      await reddit.submitComment({
        id: post.id,
        text: `🕶️ **Tonight's Door Shift (${today})** — Drop your shift report below! Which guest fooled you tonight?`,
      });
    } catch {
      // Optional comment
    }
    return c.json({ status: 'ok', postId: post.id, date: today });
  } catch (error) {
    console.error('Daily club scheduler error:', error);
    return c.json({ status: 'error', message: 'Failed to create daily club post' }, 500);
  }
});
