import { describe, expect, it } from "vitest";

import {
  buildParty,
  QuestInput,
  questDifficultyFor,
  QuestSetup,
  RUSH_DIFFICULTY,
  RUSH_FIGHTS,
  RUSH_POOL,
  runQuest,
  rushPlan,
} from "../../src/ts/games/monster-quest/quest-rules";

const rushSetup = (week: number): QuestSetup => {
  const plan = rushPlan(week);
  return {
    seed: plan.seed,
    difficulty: questDifficultyFor(RUSH_DIFFICULTY),
    party: buildParty([{ uid: "me", name: "Ann", cls: "knight" }]),
    rush: plan,
  };
};

function play(setup: QuestSetup): ReturnType<typeof runQuest> {
  const inputs: QuestInput[] = [];
  let s = runQuest(setup, inputs);
  for (let i = 0; i < 800 && !s.over; i++) {
    const p = s.pending;
    inputs.push(
      p?.kind === "pick"
        ? { kind: "vote", votes: { me: p.options.me?.[0]?.id ?? "" } }
        : p?.kind === "guard" || p?.kind === "challenge"
          ? { kind: "guard", guards: { me: true } }
          : {
              kind: "hero",
              action:
                s.heroes[0]?.ultimate !== undefined &&
                s.heroes[0].ultimateCooldown === 0
                  ? "ultimate"
                  : "skill",
              power: 1.5,
            },
    );
    s = runQuest(setup, inputs);
  }
  return s;
}

describe("monster quest boss rush", () => {
  it("same bosses all week, all different", () => {
    const a = rushPlan(1234);
    expect(rushPlan(1234)).toEqual(a);
    expect(a.fights).toHaveLength(RUSH_FIGHTS);
    expect(new Set(a.fights.map((f) => f.boss)).size).toBe(RUSH_FIGHTS);
    for (const f of a.fights) expect(RUSH_POOL).toContainEqual(f);
  });

  it("starts with a super move pick, no land vote", () => {
    const s = runQuest(rushSetup(5), []);
    expect(s.pending?.kind).toBe("pick");
    expect(s.battles).toBe(RUSH_FIGHTS);
  });

  it("a good player beats every boss in a row, each in its own land", () => {
    for (const week of [1, 2, 3, 4, 5]) {
      const setup = rushSetup(week);
      const s = play(setup);
      expect(s.won, `week ${week}`).toBe(true);
      const battles = s.events.filter((e) => e.type === "battle");
      expect(battles).toHaveLength(RUSH_FIGHTS);
      battles.forEach((b, i) => {
        if (b.type !== "battle") return;
        expect(b.monsters[0]?.kind).toBe(setup.rush?.fights[i]?.boss);
        expect(b.land).toBe(setup.rush?.fights[i]?.land);
      });
      // every boss gets angry once
      expect(s.events.filter((e) => e.type === "angry")).toHaveLength(
        RUSH_FIGHTS,
      );
      // no journey stops between bosses
      expect(s.events.some((e) => e.type === "journey")).toBe(false);
    }
  });
});
