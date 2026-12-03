export type ClubChallengePayload = {
  v: 1;
  date: string;
  clubName: string;
  challenger: string;
  score: number;
  accuracy: number;
  guestsHandled: number;
  maxStreak: number;
  postId?: string | undefined;
};

export function encodeClubChallenge(
  payload: Omit<ClubChallengePayload, 'v'>
): string {
  const full: ClubChallengePayload = {
    v: 1,
    date: payload.date.slice(0, 24),
    clubName: payload.clubName.slice(0, 40),
    challenger: payload.challenger.slice(0, 32),
    score: Math.round(payload.score),
    accuracy: Math.round(payload.accuracy),
    guestsHandled: payload.guestsHandled,
    maxStreak: payload.maxStreak,
    ...(payload.postId ? { postId: payload.postId.slice(0, 32) } : {}),
  };
  return JSON.stringify(full);
}

export function parseClubChallenge(
  raw: string | undefined | null
): ClubChallengePayload | null {
  if (!raw || typeof raw !== 'string') return null;
  try {
    const parsed = JSON.parse(raw) as Partial<ClubChallengePayload>;
    if (
      parsed.v !== 1 ||
      typeof parsed.date !== 'string' ||
      typeof parsed.clubName !== 'string' ||
      typeof parsed.challenger !== 'string' ||
      typeof parsed.score !== 'number' ||
      typeof parsed.accuracy !== 'number' ||
      typeof parsed.guestsHandled !== 'number' ||
      typeof parsed.maxStreak !== 'number'
    ) {
      return null;
    }
    return {
      v: 1,
      date: parsed.date,
      clubName: parsed.clubName,
      challenger: parsed.challenger,
      score: parsed.score,
      accuracy: parsed.accuracy,
      guestsHandled: parsed.guestsHandled,
      maxStreak: parsed.maxStreak,
      ...(typeof parsed.postId === 'string' ? { postId: parsed.postId } : {}),
    };
  } catch {
    return null;
  }
}
