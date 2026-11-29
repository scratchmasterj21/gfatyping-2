import type { MonsterKind } from "./wave-appearance";

/**
 * Typing Quest battles (no DOM): a turn-based duel. On your turn you pick a
 * move by typing its name, then type that move's words before the timer
 * runs out. Clean, fast typing lands a critical hit. Then the monster uses
 * one of its moves. Each monster kind has a trick:
 *   imp      - sometimes dodges a weak hit
 *   guardian - armour halves damage until a Power Strike breaks it
 *   slime    - sometimes splashes twice
 *   bat      - fast: your turn is shorter
 *   golem    - huge: every word is a long one
 *   mimic    - eats mistakes: each wrong key heals it
 *   ghost    - words fade while you type (shown by the battle screen)
 * Bosses also charge up a big attack every few turns - Guard!
 * Spells (Fire, Ice, Zap) open with lesson groups: once per battle, row
 * words, x1.5 damage on the floor that's weak to them.
 */

export type MoveId = "quick" | "power" | "guard" | "heal" | SpellId;
export type SpellId = "fire" | "ice" | "zap";
export const SPELL_IDS: SpellId[] = ["fire", "ice", "zap"];

export const MOVES: Record<
  MoveId,
  { name: string; emoji: string; word: string; words: number; tip: string }
> = {
  quick: {
    name: "Quick Hit",
    emoji: "⚔️",
    word: "quick",
    words: 3,
    tip: "3 short words · safe damage",
  },
  power: {
    name: "Power Strike",
    emoji: "💥",
    word: "power",
    words: 2,
    tip: "2 long words · big damage, breaks armour",
  },
  guard: {
    name: "Guard",
    emoji: "🛡️",
    word: "guard",
    words: 1,
    tip: "1 word · halves the next attack",
  },
  heal: {
    name: "Heal",
    emoji: "💚",
    word: "heal",
    words: 3,
    tip: "3 short words · restores HP",
  },
  fire: {
    name: "Fire Spell",
    emoji: "🔥",
    word: "fire",
    words: 3,
    tip: "home row words · once per battle",
  },
  ice: {
    name: "Ice Spell",
    emoji: "❄️",
    word: "ice",
    words: 3,
    tip: "top row words · once per battle",
  },
  zap: {
    name: "Zap Spell",
    emoji: "⚡",
    word: "zap",
    words: 3,
    tip: "bottom row words · once per battle",
  },
};
/** The 4 moves everyone has (spells are extra). */
export const MOVE_IDS: MoveId[] = ["quick", "power", "guard", "heal"];
export const isSpell = (m: MoveId): m is SpellId =>
  (SPELL_IDS as MoveId[]).includes(m);

/** The lesson group that opens each spell. */
export const SPELL_GROUP: Record<SpellId, { id: string; name: string }> = {
  fire: { id: "home-row", name: "Home Row" },
  ice: { id: "top-row", name: "Top Row" },
  zap: { id: "bottom-row", name: "Bottom Row" },
};

/** Spell words: home row only / top row only / lots of bottom row keys. */
export const SPELL_WORDS: Record<SpellId, string[]> = {
  fire: [
    "flask",
    "flash",
    "salad",
    "shall",
    "glass",
    "dash",
    "half",
    "fall",
    "hall",
    "glad",
    "flag",
    "ask",
    "lads",
    "gash",
  ],
  ice: [
    "type",
    "quiet",
    "power",
    "tower",
    "pretty",
    "route",
    "write",
    "equip",
    "poet",
    "rope",
    "tree",
    "wire",
    "your",
    "trip",
  ],
  zap: [
    "zebra",
    "cabin",
    "number",
    "member",
    "magic",
    "zigzag",
    "bumble",
    "maze",
    "buzz",
    "fizz",
    "mix",
    "comb",
    "cave",
    "oven",
  ],
};

/** Which spell each floor is weak to (Moss, Crystal, Ember, Moonlit). */
export const WEAK_TO: SpellId[] = ["fire", "zap", "ice", "fire"];
const SPELL_PER_WORD = 2;
const WEAK_TIMES = 1.5;
/** a bat's turn is this much of the normal time */
export const BAT_TIME = 0.75;
/** a boss charges every this many of its turns */
const BOSS_CHARGE_EVERY = 3;
const BOSS_CHARGE_TIMES = 2.5;

export const MONSTER_MOVE: Record<MonsterKind, string> = {
  slime: "Sticky Splash",
  imp: "Shadow Pounce",
  guardian: "Stone Slam",
  bat: "Wing Flap",
  golem: "Rock Stomp",
  mimic: "Chomp",
  ghost: "Spooky Swoosh",
};

export const MONSTER_TRICK: Record<MonsterKind, string> = {
  slime: "Slimes sometimes splash twice!",
  imp: "Imps can dodge weak hits - hit hard!",
  guardian: "Guardians wear armour - a Power Strike breaks it!",
  bat: "Bats are fast - your turns are shorter!",
  golem: "Golems are huge - every word is a long one!",
  mimic: "It was a Mimic! It eats mistakes - every wrong key heals it!",
  ghost: "Ghosts make words fade - read them quickly and remember!",
};

export const BOSS_TRICK =
  "Bosses charge up a big attack - type guard when they do!";

/** Damage per word for each attack. */
const QUICK_PER_WORD = 2;
const POWER_PER_WORD = 4;
const CLEAN_BONUS = 2;
const CRIT = 1.5;
/** A crit: no mistakes, finished in under this share of the time. */
export const CRIT_SHARE = 0.5;
export const HEAL_HP = 15;
/** Heals for a whole run (one more after each wave). */
export const START_POTIONS = 2;
/** Extra damage per hero level above 1. */
const LEVEL_DAMAGE = 1;
/** XP for a level: level * this. */
const XP_PER_LEVEL = 25;
const IMP_DODGE = 0.3;
const IMP_DODGE_BELOW = 6;
const SLIME_DOUBLE = 0.25;

/** Short words for quick moves, long ones for Power Strike. */
export function wordsForMove(
  move: MoveId,
  pool: string[],
  rng: () => number,
  kind?: MonsterKind,
): string[] {
  if (isSpell(move)) {
    const list = SPELL_WORDS[move];
    return Array.from(
      { length: MOVES[move].words },
      () => list[Math.floor(rng() * list.length)] ?? move,
    );
  }
  const clean = pool.filter((w) => /^[a-z]+$/.test(w));
  const list = clean.length > 0 ? clean : ["hit", "zap", "pow"];
  const short = list.filter((w) => w.length <= 4);
  const long = list.filter((w) => w.length >= 6);
  const from =
    move === "power" || kind === "golem"
      ? long.length > 0
        ? long
        : list
      : short.length > 0
        ? short
        : list;
  return Array.from(
    { length: MOVES[move].words },
    () => from[Math.floor(rng() * from.length)] ?? "hit",
  );
}

export type TypedMove = {
  move: MoveId;
  /** words finished before the timer ran out */
  wordsDone: number;
  mistakes: number;
  /** share of the turn time used, 0-1 */
  timeUsed: number;
};

export type Fighter = {
  hp: number;
  maxHp: number;
};

export type BattleState = {
  hero: Fighter & {
    level: number;
    potions: number;
    guarding: boolean;
    /** spells this hero has (from lessons) */
    spells: SpellId[];
    /** spells already cast this battle */
    spellsUsed: SpellId[];
  };
  monster: Fighter & {
    kind: MonsterKind;
    name: string;
    attack: number;
    armour: boolean;
    floorIndex: number;
    boss: boolean;
    /** a boss: its turns so far, and a big attack coming next */
    turns: number;
    charging: boolean;
  };
  over: boolean;
  won: boolean;
};

export type MoveOutcome = {
  damage: number;
  crit: boolean;
  dodged: boolean;
  armourBroke: boolean;
  healed: number;
  guarded: boolean;
  /** a spell the monster is weak to */
  weak: boolean;
  /** HP a mimic got back from mistakes */
  ate: number;
  /** lines for the message box, in order */
  lines: string[];
};

export function newBattle(input: {
  hero: {
    hp: number;
    maxHp: number;
    level: number;
    potions: number;
    spells?: SpellId[];
  };
  monster: {
    name: string;
    kind: MonsterKind;
    hp: number;
    maxHp: number;
    attack: number;
    floorIndex?: number;
    boss?: boolean;
  };
}): BattleState {
  return {
    hero: {
      ...input.hero,
      spells: input.hero.spells ?? [],
      spellsUsed: [],
      guarding: false,
    },
    monster: {
      ...input.monster,
      floorIndex: input.monster.floorIndex ?? 0,
      boss: input.monster.boss === true,
      armour: input.monster.kind === "guardian",
      turns: 0,
      charging: false,
    },
    over: false,
    won: false,
  };
}

/** Is the move usable right now? */
export const canUse = (s: BattleState, move: MoveId): boolean =>
  isSpell(move)
    ? s.hero.spells.includes(move) && !s.hero.spellsUsed.includes(move)
    : move !== "heal" || s.hero.potions > 0;

/** The spell this monster's floor is weak to. */
export const weakTo = (s: BattleState): SpellId =>
  WEAK_TO[s.monster.floorIndex % WEAK_TO.length] ?? "fire";

/** The hero's move lands (mutates the state). */
export function heroMove(
  s: BattleState,
  t: TypedMove,
  rng: () => number,
): MoveOutcome {
  const out: MoveOutcome = {
    damage: 0,
    crit: false,
    dodged: false,
    armourBroke: false,
    healed: 0,
    guarded: false,
    weak: false,
    ate: 0,
    lines: [],
  };
  const info = MOVES[t.move];
  const finished = t.wordsDone >= info.words;
  out.lines.push(`You used ${info.name}!`);
  if (t.move === "guard") {
    s.hero.guarding = finished;
    out.guarded = finished;
    out.lines.push(
      finished ? "You raise your shield!" : "Too slow - no guard!",
    );
    return out;
  }
  if (t.move === "heal") {
    s.hero.potions = Math.max(0, s.hero.potions - 1);
    const amount = Math.round(HEAL_HP * (t.wordsDone / info.words));
    const healed = Math.min(amount, s.hero.maxHp - s.hero.hp);
    s.hero.hp += healed;
    out.healed = healed;
    out.lines.push(
      healed > 0 ? `You feel better! +${healed} HP` : "It didn't work…",
    );
    return out;
  }
  const m = s.monster;
  if (m.kind === "mimic" && t.mistakes > 0 && m.hp > 0) {
    const ate = Math.min(t.mistakes, m.maxHp - m.hp);
    m.hp += ate;
    out.ate = ate;
    if (ate > 0) out.lines.push(`${m.name} ate your mistakes! +${ate} HP`);
  }
  const spell = isSpell(t.move) ? t.move : undefined;
  if (spell !== undefined) s.hero.spellsUsed.push(spell);
  const perWord =
    spell !== undefined
      ? SPELL_PER_WORD
      : t.move === "power"
        ? POWER_PER_WORD
        : QUICK_PER_WORD;
  let damage = t.wordsDone * perWord + (s.hero.level - 1) * LEVEL_DAMAGE;
  if (t.wordsDone === 0) damage = 0;
  if (finished && t.mistakes === 0) damage += CLEAN_BONUS;
  damage = Math.max(t.wordsDone > 0 ? 1 : 0, damage - t.mistakes);
  const crit = finished && t.mistakes === 0 && t.timeUsed <= CRIT_SHARE;
  if (crit) damage = Math.round(damage * CRIT);
  out.crit = crit;
  if (spell !== undefined && damage > 0 && spell === weakTo(s)) {
    damage = Math.round(damage * WEAK_TIMES);
    out.weak = true;
  }
  // tricks
  if (
    m.kind === "imp" &&
    damage > 0 &&
    damage < IMP_DODGE_BELOW &&
    rng() < IMP_DODGE
  ) {
    out.dodged = true;
    out.lines.push(`${m.name} dodged!`);
    return out;
  }
  if (m.armour) {
    if (t.move === "power" && finished) {
      m.armour = false;
      out.armourBroke = true;
      out.lines.push("Crack! The armour broke!");
    } else {
      damage = Math.ceil(damage / 2);
      out.lines.push("The armour blocked half!");
    }
  }
  if (damage === 0) {
    out.lines.push("It missed…");
    return out;
  }
  m.hp = Math.max(0, m.hp - damage);
  out.damage = damage;
  if (crit) out.lines.push("⭐ A critical hit!");
  if (out.weak) out.lines.push("💥 It's super strong!");
  out.lines.push(`${m.name} took ${damage} damage!`);
  if (m.hp === 0) {
    s.over = true;
    s.won = true;
    out.lines.push(`${m.name} fainted!`);
  }
  return out;
}

export type MonsterOutcome = {
  damage: number;
  hits: number;
  guarded: boolean;
  /** a boss started charging (no attack this turn) */
  charged: boolean;
  /** a boss let its big attack go */
  big: boolean;
  lines: string[];
};

/** The monster's turn (mutates the state). */
export function monsterMove(s: BattleState, rng: () => number): MonsterOutcome {
  const m = s.monster;
  m.turns++;
  if (m.boss && !m.charging && m.turns % BOSS_CHARGE_EVERY === 0) {
    m.charging = true;
    return {
      damage: 0,
      hits: 0,
      guarded: false,
      charged: true,
      big: false,
      lines: [
        `${m.name} is charging a BIG attack!`,
        "Quick - type guard to block it!",
      ],
    };
  }
  const big = m.charging;
  m.charging = false;
  const hits = !big && m.kind === "slime" && rng() < SLIME_DOUBLE ? 2 : 1;
  const guarded = s.hero.guarding;
  const attack = big ? Math.round(m.attack * BOSS_CHARGE_TIMES) : m.attack;
  const per = guarded ? Math.ceil(attack / 2) : attack;
  const damage = per * hits;
  s.hero.guarding = false;
  s.hero.hp = Math.max(0, s.hero.hp - damage);
  const lines = [
    big
      ? `${m.name} let its BIG attack go!`
      : `${m.name} used ${MONSTER_MOVE[m.kind]}!`,
  ];
  if (hits > 1) lines.push("It hit twice!");
  if (guarded) lines.push("Your shield blocked half!");
  lines.push(`You took ${damage} damage!`);
  if (s.hero.hp === 0) {
    s.over = true;
    s.won = false;
    lines.push("You fainted…");
  }
  return { damage, hits, guarded, charged: false, big, lines };
}

/** XP needed to reach the next level. */
export const xpForLevel = (level: number): number => level * XP_PER_LEVEL;

/** Add XP; returns the new level/xp and how many levels were gained. */
export function gainXp(
  level: number,
  xp: number,
  add: number,
): { level: number; xp: number; levelsUp: number } {
  let l = level;
  let x = xp + add;
  let up = 0;
  while (x >= xpForLevel(l)) {
    x -= xpForLevel(l);
    l++;
    up++;
  }
  return { level: l, xp: x, levelsUp: up };
}

/** HP back on a level up. */
export const LEVEL_UP_HEAL = 10;
