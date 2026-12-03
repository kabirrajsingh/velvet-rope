export type Species = 'human' | 'cat' | 'robot' | 'alien' | 'duck' | 'snoo';
export type Hat = 'none' | 'tophat' | 'crown' | 'cap' | 'beanie';
export type Glasses = 'none' | 'shades' | 'monocle';
export type ShirtColor = 'crimson' | 'emerald' | 'cobalt' | 'gold' | 'violet';
export type HeldItem = 'none' | 'banana' | 'pizza' | 'duck' | 'espresso' | 'briefcase';
export type PassTier = 'paper' | 'silver' | 'gold';

export type Decision = 'admit' | 'bounce' | 'vip' | 'bribe';

export type StampKind = 'admit' | 'bounce' | 'vip' | 'bribe' | 'busted' | 'miss';

export type BanRuleId =
  | 'no-hats'
  | 'no-shades'
  | 'no-robots'
  | 'no-green-shirts'
  | 'no-mustaches'
  | 'no-pizza';

export type PassRuleId =
  | 'even-pass'
  | 'odd-pass'
  | 'pass-over-50'
  | 'no-expired'
  | 'gold-or-silver';

export type VipRuleId =
  | 'vip-banana'
  | 'vip-snoo'
  | 'vip-crown'
  | 'vip-duck-item'
  | 'vip-cat-shades'
  | 'vip-espresso';

export type RuleDescriptor = {
  id: string;
  kind: 'ban' | 'pass' | 'vip';
  icon: string;
  shortLabel: string;
  detail: string;
};

export type Guest = {
  index: number;
  id: string;
  name: string;
  species: Species;
  hat: Hat;
  glasses: Glasses;
  mustache: boolean;
  shirt: ShirtColor;
  item: HeldItem;
  passNumber: number;
  passYear: 2025 | 2026;
  passTier: PassTier;
  skinTone: string;
  quote: string;
  expected: Decision;
  reason: string;
  bribeOffer?: number | undefined;
  bribeOutcome?: 'cash' | 'busted' | undefined;
  bribePitch?: string | undefined;
  crasherId?: string | undefined;
  redditorHandle?: string | undefined;
  redditorSnoovatar?: string | undefined;
};

export type ClubNightDef = {
  id: string;
  date: string;
  nightNumber: number;
  clubName: string;
  tagline: string;
  banRule: BanRuleId;
  passRule: PassRuleId;
  vipRule: VipRuleId;
  rules: [RuleDescriptor, RuleDescriptor, RuleDescriptor];
  twistAtIndex: number;
  twistBanRule: BanRuleId;
  twistRule: RuleDescriptor;
  votedByCommunity?: boolean | undefined;
  guests: Guest[];
};

export type CustomClubDef = ClubNightDef & {
  creator: string;
  creatorSnoovatar?: string | undefined;
  createdAt: string;
};

export type LineCrasher = {
  id: string;
  username: string;
  snoovatarUrl?: string | undefined;
  species: Species;
  hat: Hat;
  glasses: Glasses;
  mustache: boolean;
  shirt: ShirtColor;
  item: HeldItem;
  passNumber: number;
  passYear: 2025 | 2026;
  passTier: PassTier;
  skinTone: string;
  quote: string;
  seenCount: number;
  fooledCount: number;
};

export type CrashLineRequest = {
  species: Species;
  hat: Hat;
  glasses: Glasses;
  mustache: boolean;
  shirt: ShirtColor;
  item: HeldItem;
  passNumber: number;
  passYear: 2025 | 2026;
  passTier: PassTier;
  quote: string;
  date?: string | undefined;
  customClubId?: string | undefined;
};

export type CrashLineResponse = {
  crasher: LineCrasher;
  totalCrashers: number;
  expected: Decision;
};

export type TomorrowPollState = {
  tomorrowDate: string;
  options: {
    ruleId: BanRuleId;
    icon: string;
    shortLabel: string;
    votes: number;
    pct: number;
  }[];
  totalVotes: number;
  userVote?: BanRuleId | undefined;
};

export type VoteRuleRequest = {
  ruleId: BanRuleId;
  tomorrowDate?: string | undefined;
};

export type ShiftSubmission = {
  date: string;
  customClubId?: string | undefined;
  decisions: Decision[]; // decisions for guests[0..n-1] processed within 45s
  guestCrashers?: { index: number; crasherId: string }[] | undefined;
};

export type ShiftResult = {
  score: number;
  correct: number;
  wrong: number;
  vipsSpotted: number;
  bribesWon: number;
  bribesBusted: number;
  maxStreak: number;
  accuracy: number;
  guestsHandled: number;
  stamps: StampKind[];
  trickyGuestName?: string | undefined;
};

export type BribeCrowdStat = {
  guestName: string;
  tookPct: number;
  outcome: 'cash' | 'busted';
};

export type PlayerShiftProgress = {
  played: boolean;
  shifts: number;
  bestScore: number;
  bestAccuracy: number;
  bestStreak: number;
  bestGuests: number;
};

export type BouncerRankEntry = {
  username: string;
  snoovatarUrl?: string | undefined;
  score: number;
  accuracy: number;
  guests: number;
  rank: number;
};

export type InitClubPayload = {
  postId: string;
  subredditName?: string | undefined;
  mode: 'daily' | 'custom';
  username: string;
  snoovatarUrl?: string | undefined;
  streak: number;
  bestStreak: number;
  night?: ClubNightDef | undefined;
  customClub?: CustomClubDef | undefined;
  progress: PlayerShiftProgress;
  leaderboard: BouncerRankEntry[];
  hardestGuest?: { name: string; failPct: number } | undefined;
  bribeStat?: BribeCrowdStat | undefined;
  crashersCount: number;
  myCrasher?: LineCrasher | undefined;
  tomorrowPoll: TomorrowPollState;
  recentDates: string[];
};

export type SubmitShiftResponse = {
  result: ShiftResult;
  progress: PlayerShiftProgress;
  streak: number;
  rank: number;
  leaderboard: BouncerRankEntry[];
  hardestGuest?: { name: string; failPct: number } | undefined;
  bribeStat?: BribeCrowdStat | undefined;
  crashersCount: number;
  myCrasher?: LineCrasher | undefined;
};

export type CreateCustomClubRequest = {
  clubName: string;
  banRule: BanRuleId;
  passRule: PassRuleId;
  vipRule: VipRuleId;
};

export type CreateCustomClubResponse = {
  postId: string;
  postUrl: string;
  clubId: string;
};
