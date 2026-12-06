import type {
  BanRuleId,
  ClubNightDef,
  Decision,
  Glasses,
  Guest,
  Hat,
  HeldItem,
  LineCrasher,
  PassRuleId,
  PassTier,
  RuleDescriptor,
  ShiftResult,
  ShirtColor,
  Species,
  StampKind,
  VipRuleId,
} from './types';

export const EPOCH_DATE = '2026-12-01';
export const SHIFT_DURATION_SEC = 45;
export const TWIST_AT_INDEX = 10; // Guest #11 triggers the Walkie-Talkie Manager Twist!
export const BRIBE_SLOTS = new Set([6, 16, 27, 38]);
export const CAMEO_SLOTS = [3, 8, 13, 19, 24, 30, 35, 42] as const;

const BRIBE_PITCHES = [
  'Psst... slip this crisp bill under the clipboard and look the other way?',
  'Nobody checks the security cam — split this VIP tip with me?',
  'Quick favor: pretend my hat is invisible and pocket the cash!',
  'Come on, bouncer. Tonight’s rent isn’t gonna pay itself...',
];

export const BAN_RULES: Record<BanRuleId, RuleDescriptor> = {
  'no-hats': {
    id: 'no-hats',
    kind: 'ban',
    icon: '🎩',
    shortLabel: 'NO HATS',
    detail: 'Bounce anyone wearing any hat or headwear',
  },
  'no-shades': {
    id: 'no-shades',
    kind: 'ban',
    icon: '😎',
    shortLabel: 'NO SHADES',
    detail: 'Bounce anyone wearing sunglasses',
  },
  'no-robots': {
    id: 'no-robots',
    kind: 'ban',
    icon: '🤖',
    shortLabel: 'NO ROBOTS',
    detail: 'Bounce all robots (tonight is organic-only!)',
  },
  'no-green-shirts': {
    id: 'no-green-shirts',
    kind: 'ban',
    icon: '🟢',
    shortLabel: 'NO GREEN SHIRT',
    detail: 'Bounce anyone wearing a green shirt',
  },
  'no-mustaches': {
    id: 'no-mustaches',
    kind: 'ban',
    icon: '🥸',
    shortLabel: 'NO STACHES',
    detail: 'Bounce anyone with a mustache',
  },
  'no-pizza': {
    id: 'no-pizza',
    kind: 'ban',
    icon: '🍕',
    shortLabel: 'NO PIZZA',
    detail: 'Bounce anyone sneaking in pizza slices',
  },
};

export const PASS_RULES: Record<PassRuleId, RuleDescriptor> = {
  'even-pass': {
    id: 'even-pass',
    kind: 'pass',
    icon: '🔢',
    shortLabel: 'EVEN PASS #',
    detail: 'Pass number must be EVEN (ends in 0,2,4,6,8)',
  },
  'odd-pass': {
    id: 'odd-pass',
    kind: 'pass',
    icon: '🔢',
    shortLabel: 'ODD PASS #',
    detail: 'Pass number must be ODD (ends in 1,3,5,7,9)',
  },
  'pass-over-50': {
    id: 'pass-over-50',
    kind: 'pass',
    icon: '🎫',
    shortLabel: 'PASS ≥ 50',
    detail: 'Pass number must be 50 or higher',
  },
  'no-expired': {
    id: 'no-expired',
    kind: 'pass',
    icon: '📅',
    shortLabel: '2026 ONLY',
    detail: 'Bounce anyone with an EXPIRED 2025 pass',
  },
  'gold-or-silver': {
    id: 'gold-or-silver',
    kind: 'pass',
    icon: '💳',
    shortLabel: 'NO PAPER',
    detail: 'Only GOLD or SILVER passes allowed (no Paper)',
  },
};

export const VIP_RULES: Record<VipRuleId, RuleDescriptor> = {
  'vip-banana': {
    id: 'vip-banana',
    kind: 'vip',
    icon: '🍌',
    shortLabel: '🍌 = VIP!',
    detail: 'Holding a Banana? INSTANT VIP (overrides bans!)',
  },
  'vip-snoo': {
    id: 'vip-snoo',
    kind: 'vip',
    icon: '👽',
    shortLabel: 'SNOO = VIP!',
    detail: 'Any Reddit Snoo gets INSTANT VIP (overrides bans!)',
  },
  'vip-crown': {
    id: 'vip-crown',
    kind: 'vip',
    icon: '👑',
    shortLabel: '👑 = VIP!',
    detail: 'Wearing a Crown? INSTANT VIP (overrides bans!)',
  },
  'vip-duck-item': {
    id: 'vip-duck-item',
    kind: 'vip',
    icon: '🦆',
    shortLabel: '🦆 = VIP!',
    detail: 'Carrying a Rubber Duck? INSTANT VIP (overrides bans!)',
  },
  'vip-cat-shades': {
    id: 'vip-cat-shades',
    kind: 'vip',
    icon: '😎',
    shortLabel: 'COOL CAT = VIP!',
    detail: 'Any Cat wearing Shades gets INSTANT VIP!',
  },
  'vip-espresso': {
    id: 'vip-espresso',
    kind: 'vip',
    icon: '☕',
    shortLabel: '☕ = VIP!',
    detail: 'Holding an Espresso? INSTANT VIP (overrides bans!)',
  },
};

const CLUB_NAMES = [
  { name: 'Club Velvet', tagline: 'No scrubs, no expired passes, no exceptions.' },
  { name: 'The Brass Flamingo', tagline: 'Strictly curated chaos since 2026.' },
  { name: 'Lounge 404', tagline: 'If you are not on the list, you do not exist.' },
  { name: 'Studio Snoo', tagline: 'Where only the coolest accounts make it past the rope.' },
  { name: 'Midnight Espresso', tagline: 'Dress sharp. Check the clipboard. Stamp fast.' },
  { name: 'The Gilded Goose', tagline: 'High society, deeply questionable guests.' },
];

const FIRST_NAMES = [
  'Sir Quacksalot',
  'DJ Whiskers',
  'Baroness Byte',
  'Chadwick',
  'Lady Marmalade',
  'Zorp-9',
  'Lil Espresso',
  'Countess Karma',
  'Prof. Noodle',
  'Captain Bananas',
  'Mochi',
  'Vex-3000',
  'Duchess Disco',
  'Biscuit',
  'Lord Sourdough',
  'Pixel Pete',
  'Madame Velvet',
  'Gloop',
];

const QUOTES_BY_SITUATION = {
  admit: [
    'I am literally on the list, check the ink.',
    'Dress code nailed. See you on the dancefloor!',
    'Fresh pass, clean vibes, zero contraband.',
    'My therapist said I deserve a night out.',
    'Not to brag, but I read all three rules.',
  ],
  bounce: [
    'Wait — this is an emotional-support accessory!',
    'I know the DJ’s cousin’s goldfish, let me in!',
    'Come on, 2025 was basically yesterday!',
    'Technically I am only 40% robot!',
    'You cannot prove this shirt is green in this lighting.',
    'Is a slice of pizza really a crime?!',
    'Rounding up, my pass number totally counts!',
  ],
  vip: [
    'Step aside, darling — I brought the VIP signal.',
    'Pop the sparkling water, royalty has arrived!',
    'Rules are for regulars. Check the clipboard!',
    'Straight to the velvet booth, thank you kindly.',
  ],
};

const SKIN_TONES = ['#f5cba7', '#e5b887', '#c68642', '#8d5524', '#fcd5ce'];

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function getTodayUTC(): string {
  return new Date().toISOString().slice(0, 10);
}

export function getRecentDates(days = 7): string[] {
  const now = Date.now();
  const dates = Array.from({ length: days }, (_, i) =>
    new Date(now - i * 86400000).toISOString().slice(0, 10)
  );
  const valid = dates.filter((d) => d >= EPOCH_DATE);
  return valid.length > 0 ? valid : [dates[0]!];
}

export function getNightNumber(dateStr: string): number {
  const epoch = Date.parse(`${EPOCH_DATE}T00:00:00Z`);
  const cur = Date.parse(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(cur)) return 1;
  return Math.max(1, Math.floor((cur - epoch) / 86400000) + 1);
}

export function pickTwistBanRule(
  primaryBan: BanRuleId,
  rand: () => number = Math.random
): BanRuleId {
  const candidates = (Object.keys(BAN_RULES) as BanRuleId[]).filter((id) => id !== primaryBan);
  return candidates[Math.floor(rand() * candidates.length)] ?? 'no-pizza';
}

function checkBanRule(
  guest: Omit<Guest, 'expected' | 'reason' | 'quote'>,
  banRule: BanRuleId,
  prefix = ''
): string | null {
  if (banRule === 'no-hats' && guest.hat !== 'none') {
    return `${prefix}Wearing a ${guest.hat} (No Hats!)`;
  }
  if (banRule === 'no-shades' && guest.glasses === 'shades') {
    return `${prefix}Wearing 😎 sunglasses (Banned!)`;
  }
  if (banRule === 'no-robots' && guest.species === 'robot') {
    return `${prefix}Robot guest (No Robots tonight!)`;
  }
  if (banRule === 'no-green-shirts' && guest.shirt === 'emerald') {
    return `${prefix}Green shirt (No Green tonight!)`;
  }
  if (banRule === 'no-mustaches' && guest.mustache) {
    return `${prefix}Has a mustache (No Staches!)`;
  }
  if (banRule === 'no-pizza' && guest.item === 'pizza') {
    return `${prefix}Sneaking 🍕 pizza (Banned!)`;
  }
  return null;
}

function clearBanViolation(
  banRule: BanRuleId,
  state: {
    hat: Hat;
    glasses: Glasses;
    species: Species;
    shirt: ShirtColor;
    mustache: boolean;
    item: HeldItem;
  }
) {
  if (banRule === 'no-hats') state.hat = 'none';
  if (banRule === 'no-shades' && state.glasses === 'shades') state.glasses = 'none';
  if (banRule === 'no-robots' && state.species === 'robot') state.species = 'human';
  if (banRule === 'no-green-shirts' && state.shirt === 'emerald') state.shirt = 'cobalt';
  if (banRule === 'no-mustaches') state.mustache = false;
  if (banRule === 'no-pizza' && state.item === 'pizza') state.item = 'none';
}

export function evaluateGuest(
  guest: Omit<Guest, 'expected' | 'reason' | 'quote'>,
  banRule: BanRuleId,
  passRule: PassRuleId,
  vipRule: VipRuleId,
  activeTwistBan?: BanRuleId
): { expected: Decision; reason: string } {
  // 1. VIP Override always wins first!
  if (vipRule === 'vip-banana' && guest.item === 'banana') {
    return { expected: 'vip', reason: 'Holding 🍌 = Instant VIP!' };
  }
  if (vipRule === 'vip-snoo' && guest.species === 'snoo') {
    return { expected: 'vip', reason: 'Reddit Snoo = Instant VIP!' };
  }
  if (vipRule === 'vip-crown' && guest.hat === 'crown') {
    return { expected: 'vip', reason: 'Wearing 👑 = Instant VIP!' };
  }
  if (vipRule === 'vip-duck-item' && guest.item === 'duck') {
    return { expected: 'vip', reason: 'Carrying 🦆 = Instant VIP!' };
  }
  if (vipRule === 'vip-cat-shades' && guest.species === 'cat' && guest.glasses === 'shades') {
    return { expected: 'vip', reason: 'Cool Cat in 😎 = Instant VIP!' };
  }
  if (vipRule === 'vip-espresso' && guest.item === 'espresso') {
    return { expected: 'vip', reason: 'Holding ☕ = Instant VIP!' };
  }

  // 2. Primary Ban rule check
  const primaryBanReason = checkBanRule(guest, banRule);
  if (primaryBanReason) {
    return { expected: 'bounce', reason: primaryBanReason };
  }

  // 3. Mid-shift Walkie-Talkie Twist ban check
  if (activeTwistBan) {
    const twistReason = checkBanRule(guest, activeTwistBan, '📻 Twist: ');
    if (twistReason) {
      return { expected: 'bounce', reason: twistReason };
    }
  }

  // 4. Pass rule check
  if (passRule === 'even-pass' && guest.passNumber % 2 !== 0) {
    return { expected: 'bounce', reason: `Pass #${guest.passNumber} is ODD (Even only!)` };
  }
  if (passRule === 'odd-pass' && guest.passNumber % 2 === 0) {
    return { expected: 'bounce', reason: `Pass #${guest.passNumber} is EVEN (Odd only!)` };
  }
  if (passRule === 'pass-over-50' && guest.passNumber < 50) {
    return { expected: 'bounce', reason: `Pass #${guest.passNumber} is under 50!` };
  }
  if (passRule === 'no-expired' && guest.passYear === 2025) {
    return { expected: 'bounce', reason: 'Pass EXPIRED (2025)!' };
  }
  if (passRule === 'gold-or-silver' && guest.passTier === 'paper') {
    return { expected: 'bounce', reason: 'Paper pass (Gold/Silver only!)' };
  }

  return { expected: 'admit', reason: 'All rules passed — Admit!' };
}

function forceBanViolation(
  banRule: BanRuleId,
  state: {
    hat: Hat;
    glasses: Glasses;
    species: Species;
    shirt: ShirtColor;
    mustache: boolean;
    item: HeldItem;
  }
) {
  if (banRule === 'no-hats' && state.hat === 'none') state.hat = 'tophat';
  if (banRule === 'no-shades') state.glasses = 'shades';
  if (banRule === 'no-robots') state.species = 'robot';
  if (banRule === 'no-green-shirts') state.shirt = 'emerald';
  if (banRule === 'no-mustaches') state.mustache = true;
  if (banRule === 'no-pizza') state.item = 'pizza';
}

function clearVipTrigger(
  vipRule: VipRuleId,
  state: {
    hat: Hat;
    glasses: Glasses;
    species: Species;
    item: HeldItem;
  }
) {
  if (vipRule === 'vip-banana' && state.item === 'banana') state.item = 'none';
  if (vipRule === 'vip-snoo' && state.species === 'snoo') state.species = 'human';
  if (vipRule === 'vip-crown' && state.hat === 'crown') state.hat = 'none';
  if (vipRule === 'vip-duck-item' && state.item === 'duck') state.item = 'none';
  if (vipRule === 'vip-cat-shades' && state.species === 'cat' && state.glasses === 'shades') {
    state.species = 'human';
  }
  if (vipRule === 'vip-espresso' && state.item === 'espresso') state.item = 'none';
}

export function buildGuestQueue(
  seedKey: string,
  banRule: BanRuleId,
  passRule: PassRuleId,
  vipRule: VipRuleId,
  twistBanRule: BanRuleId,
  count = 65
): Guest[] {
  const rand = mulberry32(hashString(seedKey));
  const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(rand() * arr.length)]!;

  const allSpecies: Species[] = ['human', 'cat', 'robot', 'alien', 'duck', 'snoo'];
  const allHats: Hat[] = ['none', 'none', 'tophat', 'crown', 'cap', 'beanie'];
  const allGlasses: Glasses[] = ['none', 'none', 'shades', 'monocle'];
  const allShirts: ShirtColor[] = ['crimson', 'emerald', 'cobalt', 'gold', 'violet'];
  const allItems: HeldItem[] = ['none', 'none', 'banana', 'pizza', 'duck', 'espresso', 'briefcase'];
  const allTiers: PassTier[] = ['paper', 'silver', 'gold'];

  const guests: Guest[] = [];
  const twistShowcaseSlots = new Set([TWIST_AT_INDEX, TWIST_AT_INDEX + 3, TWIST_AT_INDEX + 7]);

  for (let i = 0; i < count; i++) {
    const activeTwist = i >= TWIST_AT_INDEX ? twistBanRule : undefined;
    const isBribeSlot = BRIBE_SLOTS.has(i);
    const isTwistShowcase = Boolean(activeTwist) && twistShowcaseSlots.has(i) && !isBribeSlot;

    // Gentle First-3 Onboarding Ramp: #1 Clean Admit -> #2 Visual Ban Bounce -> #3 Clear VIP (+2s!)
    // Thereafter balanced ~42% admit, ~38% bounce, ~20% vip (with guaranteed Twist checks & Bribe slots)
    const targetRoll = rand();
    const target: Decision =
      i === 0
        ? 'admit'
        : i === 1
          ? 'bounce'
          : i === 2
            ? 'vip'
            : isBribeSlot || isTwistShowcase
              ? 'bounce'
              : targetRoll < 0.42
                ? 'admit'
                : targetRoll < 0.8
                  ? 'bounce'
                  : 'vip';

    let chosen: Guest | null = null;
    for (let tries = 0; tries < 30; tries++) {
      const attrs = {
        species: pick(allSpecies),
        hat: pick(allHats),
        glasses: pick(allGlasses),
        mustache: rand() < 0.28,
        shirt: pick(allShirts),
        item: pick(allItems),
      };
      let passNumber = 10 + Math.floor(rand() * 89);
      let passYear: 2025 | 2026 = rand() < 0.25 ? 2025 : 2026;
      let passTier = pick(allTiers);

      const makePassClean = () => {
        if (passRule === 'even-pass' && passNumber % 2 !== 0) passNumber += 1;
        if (passRule === 'odd-pass' && passNumber % 2 === 0) passNumber += 1;
        if (passRule === 'pass-over-50' && passNumber < 50) passNumber = 50 + (passNumber % 45);
        if (passRule === 'no-expired') passYear = 2026;
        if (passRule === 'gold-or-silver' && passTier === 'paper') passTier = 'gold';
      };

      // Nudge attributes toward target so we always get a rich, juicy mix
      if (target === 'vip') {
        if (vipRule === 'vip-banana') attrs.item = 'banana';
        else if (vipRule === 'vip-snoo') attrs.species = 'snoo';
        else if (vipRule === 'vip-crown') attrs.hat = 'crown';
        else if (vipRule === 'vip-duck-item') attrs.item = 'duck';
        else if (vipRule === 'vip-cat-shades') {
          attrs.species = 'cat';
          attrs.glasses = 'shades';
        } else if (vipRule === 'vip-espresso') attrs.item = 'espresso';
      } else if (target === 'admit') {
        clearVipTrigger(vipRule, attrs);
        clearBanViolation(banRule, attrs);
        if (activeTwist) clearBanViolation(activeTwist, attrs);
        makePassClean();
      } else if (i === 1) {
        // Guest #2 onboarding: clean pass, clearly breaks tonight's visual Ban rule!
        clearVipTrigger(vipRule, attrs);
        makePassClean();
        forceBanViolation(banRule, attrs);
        clearVipTrigger(vipRule, attrs);
      } else if (isTwistShowcase && activeTwist) {
        // Guarantee the new Walkie-Talkie 4th rule actually tests the player right after Guest #11!
        clearVipTrigger(vipRule, attrs);
        clearBanViolation(banRule, attrs);
        makePassClean();
        forceBanViolation(activeTwist, attrs);
        clearVipTrigger(vipRule, attrs);
      } else if (isBribeSlot && tries === 0) {
        // Ensure bribe guest clearly breaks a rule (never paper-ambiguous)
        passYear = 2025;
        if (banRule === 'no-hats') attrs.hat = 'tophat';
      }

      const draft = {
        index: i,
        id: `g-${i}`,
        name: FIRST_NAMES[(i * 7 + Math.floor(rand() * FIRST_NAMES.length)) % FIRST_NAMES.length]!,
        species: attrs.species,
        hat: attrs.hat,
        glasses: attrs.glasses,
        mustache: attrs.mustache,
        shirt: attrs.shirt,
        item: attrs.item,
        passNumber,
        passYear,
        passTier,
        skinTone: pick(SKIN_TONES),
      };

      const evalRes = evaluateGuest(draft, banRule, passRule, vipRule, activeTwist);
      if (evalRes.expected === target || tries === 29) {
        const quotes = QUOTES_BY_SITUATION[evalRes.expected === 'bribe' ? 'bounce' : evalRes.expected];
        const bribeFields = isBribeSlot
          ? {
              bribeOffer: i >= 16 ? 450 : 350,
              bribeOutcome: (rand() < 0.55 ? 'cash' : 'busted') as 'cash' | 'busted',
              bribePitch: pick(BRIBE_PITCHES),
            }
          : {};
        chosen = {
          ...draft,
          expected: evalRes.expected,
          reason: evalRes.reason,
          quote: isBribeSlot ? bribeFields.bribePitch! : pick(quotes),
          ...bribeFields,
        };
        break;
      }
    }
    guests.push(chosen!);
  }

  return guests;
}

const nightCache = new Map<string, ClubNightDef>();

export function getTomorrowUTC(dateStr?: string): string {
  const base = dateStr ?? getTodayUTC();
  const ms = Date.parse(`${base}T00:00:00Z`);
  const next = Number.isNaN(ms) ? Date.now() + 86400000 : ms + 86400000;
  return new Date(next).toISOString().slice(0, 10);
}

export function getTomorrowRuleCandidates(
  tomorrowDateStr: string
): [BanRuleId, BanRuleId, BanRuleId] {
  const rand = mulberry32(hashString(`velvet-rope:poll:${tomorrowDateStr}`));
  const pool = [...(Object.keys(BAN_RULES) as BanRuleId[])];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [pool[i], pool[j]] = [pool[j]!, pool[i]!];
  }
  return [pool[0]!, pool[1]!, pool[2]!];
}

export const SEEDED_CRASHERS: LineCrasher[] = [
  {
    id: 'seed-snoo-party',
    username: 'SnooParty',
    species: 'snoo',
    hat: 'tophat',
    glasses: 'shades',
    mustache: false,
    shirt: 'crimson',
    item: 'banana',
    passNumber: 42,
    passYear: 2026,
    passTier: 'gold',
    skinTone: '#ffffff',
    quote: 'Tell the DJ I brought emergency bananas!',
    seenCount: 14,
    fooledCount: 5,
  },
  {
    id: 'seed-pixel-bouncer',
    username: 'PixelBouncer',
    species: 'robot',
    hat: 'cap',
    glasses: 'monocle',
    mustache: true,
    shirt: 'emerald',
    item: 'espresso',
    passNumber: 88,
    passYear: 2025,
    passTier: 'silver',
    skinTone: '#f5cba7',
    quote: 'Wait—2025 passes still scan if you squint!',
    seenCount: 11,
    fooledCount: 6,
  },
  {
    id: 'seed-captain-karma',
    username: 'CaptainKarma',
    species: 'cat',
    hat: 'crown',
    glasses: 'shades',
    mustache: false,
    shirt: 'gold',
    item: 'pizza',
    passNumber: 69,
    passYear: 2026,
    passTier: 'gold',
    skinTone: '#fb923c',
    quote: 'Brought club pizza. Totally legal. Don’t check the clipboard.',
    seenCount: 9,
    fooledCount: 4,
  },
];

export function sanitizeBluffQuote(raw: string): string {
  const cleaned = raw
    .replace(/https?:\/\/\S+/gi, '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
  if (!cleaned) {
    return 'Totally on the list, check the back of the clipboard!';
  }
  if (/\b(fuck|shit|bitch|slur|nigger|faggot|cunt)\b/i.test(cleaned)) {
    return 'My lawyer advised me not to read the dress code tonight.';
  }
  return cleaned;
}

export function crasherToGuest(
  crasher: LineCrasher,
  slotIndex: number,
  club: Pick<ClubNightDef, 'banRule' | 'passRule' | 'vipRule' | 'twistAtIndex' | 'twistBanRule'>
): Guest {
  const activeTwist = slotIndex >= club.twistAtIndex ? club.twistBanRule : undefined;
  const draft = {
    index: slotIndex,
    id: `crash-${slotIndex}-${crasher.id}`,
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
  };
  const evalRes = evaluateGuest(draft, club.banRule, club.passRule, club.vipRule, activeTwist);
  return {
    ...draft,
    quote: crasher.quote,
    expected: evalRes.expected,
    reason: evalRes.reason,
    crasherId: crasher.id,
    redditorHandle: `u/${crasher.username}`,
    redditorSnoovatar: crasher.snoovatarUrl,
  };
}

export function injectLineCrashers(
  club: ClubNightDef,
  crashers: LineCrasher[],
  explicitSlots?: { index: number; crasherId: string }[]
): ClubNightDef {
  if (crashers.length === 0) return club;
  const guests = [...club.guests];

  if (explicitSlots && explicitSlots.length > 0) {
    const byId = new Map(crashers.map((c) => [c.id, c]));
    const allowed = new Set<number>(CAMEO_SLOTS);
    for (const pair of explicitSlots) {
      if (!allowed.has(pair.index)) continue;
      const found = byId.get(pair.crasherId);
      if (!found || pair.index >= guests.length) continue;
      guests[pair.index] = crasherToGuest(found, pair.index, club);
    }
    return { ...club, guests };
  }

  const maxSlots = Math.min(crashers.length, CAMEO_SLOTS.length);
  for (let i = 0; i < maxSlots; i++) {
    const slotIdx = CAMEO_SLOTS[i]!;
    if (slotIdx < guests.length) {
      guests[slotIdx] = crasherToGuest(crashers[i]!, slotIdx, club);
    }
  }
  return { ...club, guests };
}

export function getDailyClubNight(dateStr: string, overrideBanRule?: BanRuleId): ClubNightDef {
  const validOverride = overrideBanRule && BAN_RULES[overrideBanRule] ? overrideBanRule : undefined;
  const cacheKey = `${dateStr}:${validOverride ?? 'default'}`;
  const cached = nightCache.get(cacheKey);
  if (cached) return cached;

  const nightNumber = getNightNumber(dateStr);
  const rand = mulberry32(hashString(`velvet-rope:${dateStr}`));

  const banIds = Object.keys(BAN_RULES) as BanRuleId[];
  const passIds = Object.keys(PASS_RULES) as PassRuleId[];
  const vipIds = Object.keys(VIP_RULES) as VipRuleId[];

  const defaultBanRule = banIds[Math.floor(rand() * banIds.length)]!;
  const banRule = validOverride ?? defaultBanRule;
  const passRule = passIds[Math.floor(rand() * passIds.length)]!;
  const vipRule = vipIds[Math.floor(rand() * vipIds.length)]!;
  const twistBanRule = pickTwistBanRule(banRule, rand);
  const club = CLUB_NAMES[(nightNumber - 1) % CLUB_NAMES.length]!;

  const night: ClubNightDef = {
    id: `night-${dateStr}`,
    date: dateStr,
    nightNumber,
    clubName: club.name,
    tagline: club.tagline,
    banRule,
    passRule,
    vipRule,
    rules: [BAN_RULES[banRule], PASS_RULES[passRule], VIP_RULES[vipRule]],
    twistAtIndex: TWIST_AT_INDEX,
    twistBanRule,
    twistRule: BAN_RULES[twistBanRule],
    ...(validOverride ? { votedByCommunity: true } : {}),
    guests: buildGuestQueue(
      `velvet-rope:${dateStr}:guests:${banRule}`,
      banRule,
      passRule,
      vipRule,
      twistBanRule,
      65
    ),
  };
  nightCache.set(cacheKey, night);
  return night;
}

/**
 * Deterministic shift scorer — identical on client & server for anti-cheat verification.
 */
export function scoreShift(guests: Guest[], decisions: Decision[]): ShiftResult {
  let score = 0;
  let streak = 0;
  let maxStreak = 0;
  let correct = 0;
  let wrong = 0;
  let vipsSpotted = 0;
  let bribesWon = 0;
  let bribesBusted = 0;
  const stamps: StampKind[] = [];
  let trickyGuestName: string | undefined;

  const count = Math.min(guests.length, decisions.length);
  for (let i = 0; i < count; i++) {
    const g = guests[i]!;
    const d = decisions[i]!;

    if (d === 'bribe' && g.bribeOffer && g.bribeOutcome) {
      if (g.bribeOutcome === 'cash') {
        correct++;
        bribesWon++;
        streak++;
        if (streak > maxStreak) maxStreak = streak;
        score += g.bribeOffer;
        stamps.push('bribe');
      } else {
        wrong++;
        bribesBusted++;
        streak = 0;
        score = Math.max(0, score - 250);
        stamps.push('busted');
        if (!trickyGuestName) trickyGuestName = g.name;
      }
      continue;
    }

    if (d === g.expected) {
      correct++;
      streak++;
      if (streak > maxStreak) maxStreak = streak;
      const mult = Math.min(5, 1 + Math.floor(streak / 4));
      const base = d === 'vip' ? 200 : 100;
      score += base * mult;
      if (d === 'vip') vipsSpotted++;
      stamps.push(d === 'vip' ? 'vip' : d === 'bounce' ? 'bounce' : 'admit');
    } else {
      wrong++;
      streak = 0;
      score = Math.max(0, score - 50);
      stamps.push('miss');
      if (!trickyGuestName) trickyGuestName = g.name;
    }
  }

  const accuracy = count > 0 ? Math.round((correct / count) * 100) : 0;
  return {
    score,
    correct,
    wrong,
    vipsSpotted,
    bribesWon,
    bribesBusted,
    maxStreak,
    accuracy,
    guestsHandled: count,
    stamps,
    trickyGuestName,
  };
}

export function formatDisplayDate(dateStr: string): string {
  const ms = Date.parse(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(ms)) return dateStr;
  return new Date(ms).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

export function getTimeUntilNextUTC(nowMs = Date.now()): string {
  const now = new Date(nowMs);
  const nextUtc = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() + 1,
    0,
    0,
    0
  );
  const diffSec = Math.max(0, Math.floor((nextUtc - nowMs) / 1000));
  const hrs = Math.floor(diffSec / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  return `${String(hrs).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m`;
}
