import { describe, expect, it } from "vitest";

import {
  buildParty,
  QuestInput,
  questAwards,
  questDifficultyFor,
  QuestSetup,
  RALLY_WORDS,
  rallyWords,
  runQuest,
} from "../../src/ts/games/monster-quest/quest-rules";

const duo = (): QuestSetup => ({
  seed: 7,
  difficulty: questDifficultyFor("Medium"),
  party: buildParty([
    { uid: "a", name: "Ann", cls: "knight" },
    { uid: "b", name: "Ben", cls: "mage" },
  ]),
});

/**
 * Answer prompts until player `who`'s first hero turn, then give that turn
 * `rally`. Returns the state right after that turn.
 */
function firstTurnOf(
  setup: QuestSetup,
  who: string,
  rally?: Record<string, number>,
): ReturnType<typeof runQuest> {
  const inputs: QuestInput[] = [];
  let s = runQuest(setup, inputs);
  for (let i = 0; i < 200; i++) {
    const p = s.pending;
    if (p === null) break;
    if (p.kind === "vote" || p.kind === "pick") {
      const votes = Object.fromEntries(
        p.voters.map((u) => [u, p.options[0]?.id ?? ""]),
      );
      inputs.push({ kind: "vote", votes });
    } else if (p.kind === "hero") {
      // a weak swing that adds no spirit of its own
      const input: QuestInput = { kind: "hero", action: "attack", power: 0.5 };
      if (p.uid === who) {
        inputs.push(rally === undefined ? input : { ...input, rally });
        return runQuest(setup, inputs);
      }
      inputs.push(input);
    } else {
      inputs.push({ kind: "guard", guards: {} });
    }
    s = runQuest(setup, inputs);
  }
  throw new Error(`no turn for ${who}`);
}

describe("monster quest rally", () => {
  it("rally words come from the room's level and stay the same", () => {
    const d = questDifficultyFor("Medium");
    const w = rallyWords(7, 4, "b", d);
    expect(w).toHaveLength(RALLY_WORDS);
    expect(rallyWords(7, 4, "b", d)).toEqual(w);
    for (const word of w) expect(d.words).toContain(word);
  });

  it("a finished rally adds one Team Spirit point and counts for the award", () => {
    const plain = firstTurnOf(duo(), "a");
    const rallied = firstTurnOf(duo(), "a", { b: RALLY_WORDS });
    expect(rallied.spirit).toBe(plain.spirit + 1);
    const ben = rallied.heroes.find((h) => h.uid === "b");
    expect(rallied.stats[ben?.slot ?? -1]?.rallies).toBe(1);
    expect(
      questAwards(rallied.heroes, rallied.stats).some((a) =>
        a.title.startsWith("Top cheerleader"),
      ),
    ).toBe(true);
  });

  it("no extra for typing more, nothing for half a rally or for yourself", () => {
    const plain = firstTurnOf(duo(), "a");
    expect(firstTurnOf(duo(), "a", { b: 99 }).spirit).toBe(plain.spirit + 1);
    expect(firstTurnOf(duo(), "a", { b: 2 }).spirit).toBe(plain.spirit);
    expect(firstTurnOf(duo(), "a", { a: 3 }).spirit).toBe(plain.spirit);
    // someone who isn't in the party
    expect(firstTurnOf(duo(), "a", { zed: 3 }).spirit).toBe(plain.spirit);
  });
});
