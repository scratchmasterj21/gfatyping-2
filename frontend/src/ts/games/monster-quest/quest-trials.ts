import {
  buildParty,
  CLASS_INFO,
  HeroClass,
  heroId,
  LandId,
  MonsterKind,
  QuestDifficulty,
  QuestSetup,
  QuestState,
} from "./quest-rules";

/**
 * Hero Trials: one short battle per hero, against monsters that show what
 * the hero's skill is good for. Stars: ★ win, ★★ also use your skill 3
 * times, ★★★ also meet the hero's own goal.
 *
 * Coins: api/claim-reward.ts (type "heroTrial") pays TRIAL_STAR_COINS per
 * new star, once, for heroes you can play; best stars live in
 * heroTrialStars on the user doc.
 */

export type TrialInfo = {
  land: LandId;
  monsters: MonsterKind[];
  /** what this trial teaches */
  lesson: string;
  /** the ★★★ goal, said to the kids */
  goal: string;
  met: (st: QuestState, slot: number) => boolean;
};

/** Coins for each new star. Mirrors api/claim-reward.ts. */
export const TRIAL_STAR_COINS = 5;
/** ★★ needs the skill this many times */
export const TRIAL_SKILL_USES = 3;

/** Moves a hero's helpers make on their own (not the hero's turn). */
const HELPER_MOVES = new Set(["Spirit Pounce", "Turret Shot", "Totem Pulse"]);

type ActionEvent = Extract<QuestState["events"][number], { type: "action" }>;

const myActions = (st: QuestState, slot: number): ActionEvent[] =>
  st.events.filter(
    (e): e is ActionEvent => e.type === "action" && e.actor === heroId(slot),
  );

/** Turns the hero took (spirit / turret / totem moves don't count). */
export const trialTurns = (st: QuestState, slot: number): number =>
  myActions(st, slot).filter((e) => !HELPER_MOVES.has(e.move)).length;

/** Times the hero used their skill. */
export function trialSkillUses(st: QuestState, slot: number): number {
  const hero = st.heroes[slot];
  if (hero === undefined) return 0;
  const skill = CLASS_INFO[hero.cls].skill;
  return myActions(st, slot).filter(
    (e) => e.move === skill || (hero.cls === "healer" && e.move === "Wake Up"),
  ).length;
}

const winIn =
  (turns: number) =>
  (st: QuestState, slot: number): boolean =>
    trialTurns(st, slot) <= turns;
const noneFall = (st: QuestState): boolean => st.heroes.every((h) => h.hp > 0);
const topDamage = (st: QuestState, slot: number): boolean => {
  const mine = st.stats[slot]?.damage ?? 0;
  return st.heroes.every((h) => (st.stats[h.slot]?.damage ?? 0) <= mine);
};
/** One use of the skill hit every monster (3 of them). */
const hitAll =
  (skill: string) =>
  (st: QuestState, slot: number): boolean =>
    myActions(st, slot).some(
      (e) =>
        e.move === skill &&
        e.hits.filter((h) => h.id.startsWith("m") && h.miss !== true).length >=
          3,
    );
const healed =
  (amount: number) =>
  (st: QuestState, slot: number): boolean =>
    (st.stats[slot]?.healed ?? 0) >= amount;

export const TRIALS: Record<HeroClass, TrialInfo> = {
  knight: {
    land: "castle",
    monsters: ["skeleton", "skeleton", "slime"],
    lesson: "Power Strike is one huge hit - finish monsters fast",
    goal: "Win in 9 of your turns or fewer",
    met: winIn(9),
  },
  mage: {
    land: "mountain",
    monsters: ["snowman", "snowman", "snowman"],
    lesson: "Fire Storm hits everyone - and melts snowmen double",
    goal: "Deal the most damage on your team",
    met: topDamage,
  },
  healer: {
    land: "forest",
    monsters: ["snake", "snake", "wasp"],
    lesson: "Heal cures poison and wakes friends up",
    goal: "Heal 80 health",
    met: healed(80),
  },
  guardian: {
    land: "mountain",
    monsters: ["wolf", "wolf", "toad"],
    lesson: "Protect a friend and take the hits for them",
    goal: "No hero falls",
    met: noneFall,
  },
  paladin: {
    land: "castle",
    monsters: ["skeleton", "skeleton", "imp"],
    lesson: "Smite hits and heals the weakest friend",
    goal: "No hero falls",
    met: noneFall,
  },
  rogue: {
    land: "jungle",
    monsters: ["monkey", "monkey", "mimic"],
    lesson: "Sneak Attack grabs gold - and hits harder after a monster attacks",
    goal: "Finish with 15 gold or more",
    met: (st) => st.gold >= 15,
  },
  ranger: {
    land: "forest",
    monsters: ["bat", "bat", "wisp"],
    lesson: "Arrows hit flying monsters, and bats can't dodge them",
    goal: "Win in 7 of your turns or fewer",
    met: winIn(7),
  },
  summoner: {
    land: "forest",
    monsters: ["slime", "mushroom", "snake"],
    lesson: "Your spirit friend attacks after every turn",
    goal: "Your spirit attacks 4 times",
    met: (st, slot) =>
      myActions(st, slot).filter((e) => e.move === "Spirit Pounce").length >= 4,
  },
  monk: {
    land: "peaks",
    monsters: ["fox", "fox", "toad"],
    lesson: "Flurry hits twice - foxes can only dodge one",
    goal: "Win in 10 of your turns or fewer",
    met: winIn(10),
  },
  ninja: {
    land: "castle",
    monsters: ["ghost", "ghost", "imp"],
    lesson: "Shadow Swipe hits faded ghosts and grabs stolen potions back",
    goal: "Finish with all 3 potions",
    met: (st) => st.potions >= 3,
  },
  sorcerer: {
    land: "canyon",
    monsters: ["tumbleweed", "tumbleweed", "scorpion"],
    lesson: "Chain Lightning bounces to every monster",
    goal: "Hit all 3 monsters with one Chain Lightning",
    met: hitAll("Chain Lightning"),
  },
  bard: {
    land: "forest",
    monsters: ["wolf", "snake", "slime"],
    lesson: "Cheer Song makes a friend's next move a critical",
    goal: "Your team lands 3 critical hits",
    met: (st) =>
      st.heroes.reduce((n, h) => n + (st.stats[h.slot]?.crits ?? 0), 0) >= 3,
  },
  berserker: {
    land: "ruins",
    monsters: ["beetle", "beetle", "slime"],
    lesson: "Cleave hits everyone and cracks beetle shells",
    goal: "Hit all 3 monsters with one Cleave",
    met: hitAll("Cleave"),
  },
  druid: {
    land: "ruins",
    monsters: ["wisp", "wisp", "wasp"],
    lesson: "Thorn Storm is magic - it reaches floating wisps",
    goal: "No hero falls",
    met: noneFall,
  },
  hunter: {
    land: "jungle",
    monsters: ["croc", "croc", "monkey"],
    lesson: "Hunter's Mark shows a croc's disguise - everyone hits it harder",
    goal: "Mark 2 different monsters",
    met: (st, slot) =>
      new Set(
        myActions(st, slot)
          .filter((e) => e.move === "Hunter's Mark")
          .map((e) => e.hits[0]?.id),
      ).size >= 2,
  },
  shaman: {
    land: "jungle",
    monsters: ["wasp", "snake", "wolf"],
    lesson: "The totem heals the whole team after each of your turns",
    goal: "Heal 80 health",
    met: healed(80),
  },
  lancer: {
    land: "forest",
    monsters: ["bat", "wisp", "slime"],
    lesson: "Sky Jump reaches flying monsters and keeps you safe",
    goal: "Win in 9 of your turns or fewer",
    met: winIn(9),
  },
  samurai: {
    land: "canyon",
    monsters: ["scorpion", "wolf", "wolf"],
    lesson: "Fast, clean typing makes Iaido Slash a huge critical",
    goal: "Land 2 critical hits",
    met: (st, slot) => (st.stats[slot]?.crits ?? 0) >= 2,
  },
  engineer: {
    land: "canyon",
    monsters: ["tumbleweed", "tumbleweed", "tumbleweed"],
    lesson: "Grenades hit every monster - great against a crowd",
    goal: "Hit all 3 monsters with one Grenade",
    met: hitAll("Grenade"),
  },
  cleric: {
    land: "canyon",
    monsters: ["toad", "wolf", "dustdevil"],
    lesson: "Bless puts a shield on a friend that soaks up hits",
    goal: "No hero falls",
    met: noneFall,
  },
};

/** 0 = lost; ★ win, +★ skill used 3 times, +★ the hero's goal. */
export function trialStars(st: QuestState, slot: number): number {
  if (!st.won) return 0;
  const hero = st.heroes[slot];
  if (hero === undefined) return 1;
  return (
    1 +
    (trialSkillUses(st, slot) >= TRIAL_SKILL_USES ? 1 : 0) +
    (TRIALS[hero.cls].met(st, slot) ? 1 : 0)
  );
}

/** A solo trial with computer helpers, words at the student's level. */
export function trialSetup(
  player: { uid: string; name: string; cls: HeroClass },
  difficulty: QuestDifficulty,
  seed: number,
): QuestSetup {
  const t = TRIALS[player.cls];
  return {
    seed,
    difficulty,
    party: buildParty([player]),
    trial: { hero: player.cls, land: t.land, monsters: t.monsters },
  };
}
