import { describe, expect, it } from "vitest";

import {
  CLASS_INFO,
  HERO_CLASSES,
  HeroClass,
  QuestInput,
  questDifficultyFor,
  runQuest,
} from "../../src/ts/games/monster-quest/quest-rules";
import {
  TRIALS,
  trialSetup,
  trialSkillUses,
  trialStars,
} from "../../src/ts/games/monster-quest/quest-trials";

/** Good typing; skill every turn, ally skills on the weakest friend. */
function play(cls: HeroClass, level: string, seed: number) {
  const setup = trialSetup(
    { uid: "me", name: "Ann", cls },
    questDifficultyFor(level),
    seed,
  );
  const inputs: QuestInput[] = [];
  let s = runQuest(setup, inputs);
  for (let i = 0; i < 300 && !s.over; i++) {
    const p = s.pending;
    if (p?.kind === "guard" || p?.kind === "challenge") {
      inputs.push({ kind: "guard", guards: { me: true } });
    } else {
      const reachable = s.monsters.filter(
        (m) => m.hp > 0 && !m.faded && !m.flying,
      );
      const target =
        (reachable[0] ?? s.monsters.find((m) => m.hp > 0))?.index ?? 0;
      const low = [...s.heroes]
        .filter((h) => h.hp > 0)
        .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
      const down = s.heroes.find((h) => h.hp <= 0);
      inputs.push({
        kind: "hero",
        action: "skill",
        target:
          CLASS_INFO[cls].skillTarget === "ally" ? (down ?? low)?.slot : target,
        power: 1.5,
      });
    }
    s = runQuest(setup, inputs);
  }
  return s;
}

describe("monster quest hero trials", () => {
  it("every hero has a trial: one battle in its land", () => {
    for (const cls of HERO_CLASSES) {
      const t = TRIALS[cls];
      expect(t.monsters.length, cls).toBeGreaterThan(0);
      const s = runQuest(
        trialSetup(
          { uid: "me", name: "Ann", cls },
          questDifficultyFor("Easy"),
          1,
        ),
        [],
      );
      expect(s.battles).toBe(1);
      expect(s.land).toBe(t.land);
      const first = s.events.find((e) => e.type === "battle");
      expect(
        first?.type === "battle" ? first.monsters.map((m) => m.kind) : [],
      ).toEqual(t.monsters);
    }
  });

  it("good typing wins every trial and uses the skill", () => {
    for (const level of ["Easy", "Hard"]) {
      for (const cls of HERO_CLASSES) {
        const s = play(cls, level, 7);
        expect(s.won, `${cls} ${level}`).toBe(true);
        expect(trialStars(s, 0), `${cls} ${level}`).toBeGreaterThanOrEqual(1);
        expect(trialSkillUses(s, 0), `${cls} ${level}`).toBeGreaterThan(0);
      }
    }
  });

  it("every hero's ★★★ goal can be reached", () => {
    for (const cls of HERO_CLASSES) {
      const best = Math.max(
        ...[1, 2, 3, 4, 5, 6, 7, 8].flatMap((seed) =>
          ["Easy", "Medium", "Hard"].map((lvl) =>
            trialStars(play(cls, lvl, seed), 0),
          ),
        ),
      );
      expect(best, cls).toBe(3);
    }
  });

  it("losing gives no stars", () => {
    const setup = trialSetup(
      { uid: "me", name: "Ann", cls: "knight" },
      questDifficultyFor("Hard"),
      3,
    );
    const inputs: QuestInput[] = [];
    let s = runQuest(setup, inputs);
    for (let i = 0; i < 300 && !s.over; i++) {
      inputs.push(
        s.pending?.kind === "guard"
          ? { kind: "guard", guards: { me: false } }
          : { kind: "hero", action: "defend", power: 0.1 },
      );
      s = runQuest(setup, inputs);
    }
    if (!s.won) expect(trialStars(s, 0)).toBe(0);
  });
});
