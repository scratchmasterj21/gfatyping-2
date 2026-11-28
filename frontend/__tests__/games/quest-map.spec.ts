import { describe, expect, it } from "vitest";

import {
  QUEST_MAP_GROUPS,
  questMapPayout,
  questMapStageLessons,
} from "../../../api/_lib/quest-map";
import { lessonGroups } from "../../src/ts/lessons/lessons-data";
import {
  bossStageId,
  MAP_CHEST,
  MAP_STAGES,
  MAP_WORLDS,
  stageOpen,
  stageStars,
} from "../../src/ts/games/monster-quest/quest-map";
import {
  buildParty,
  HeroState,
  QuestInput,
  questDifficultyFor,
  QuestSetup,
  runQuest,
} from "../../src/ts/games/monster-quest/quest-rules";

/** Play a stage answering every prompt well. */
function play(setup: QuestSetup): ReturnType<typeof runQuest> {
  const inputs: QuestInput[] = [];
  let s = runQuest(setup, inputs);
  for (let i = 0; i < 400 && !s.over; i++) {
    const p = s.pending;
    inputs.push(
      p?.kind === "pick"
        ? { kind: "vote", votes: { me: p.options.me?.[0]?.id ?? "" } }
        : p?.kind === "vote"
          ? { kind: "vote", votes: { me: p.options[0]?.id ?? "" } }
          : p?.kind === "guard" || p?.kind === "challenge"
            ? { kind: "guard", guards: { me: true } }
            : { kind: "hero", action: "skill", power: 1.5 },
    );
    s = runQuest(setup, inputs);
  }
  return s;
}

describe("monster quest adventure map", () => {
  it("has a stage per lesson and a boss per world, matching the lessons", () => {
    expect(new Set(MAP_STAGES.map((s) => s.id)).size).toBe(MAP_STAGES.length);
    for (const w of MAP_WORLDS) {
      const group = lessonGroups.find((g) => g.id === w.group);
      expect(group, w.group).toBeDefined();
      expect(w.lessons.map((l) => l.id)).toEqual(
        group?.lessons.map((l) => l.id),
      );
      // the server knows the same stages
      expect(QUEST_MAP_GROUPS[w.group]).toEqual(w.lessons.map((l) => l.id));
    }
    expect(Object.keys(QUEST_MAP_GROUPS)).toEqual(
      MAP_WORLDS.map((w) => w.group),
    );
    expect(MAP_STAGES.filter((s) => s.boss !== undefined)).toHaveLength(
      MAP_WORLDS.length,
    );
  });

  it("opens a stage with its lesson, a boss with the whole world", () => {
    const done = new Set(["home-index", "home-middle"]);
    const lessonDone = (id: string): boolean => done.has(id);
    const byId = (id: string) => MAP_STAGES.find((s) => s.id === id)!;
    expect(stageOpen(byId("home-index"), lessonDone)).toBe(true);
    expect(stageOpen(byId("home-ring"), lessonDone)).toBe(false);
    expect(stageOpen(byId(bossStageId("home-row")), lessonDone)).toBe(false);
    for (const l of MAP_WORLDS[0]!.lessons) done.add(l.id);
    expect(stageOpen(byId(bossStageId("home-row")), lessonDone)).toBe(true);
  });

  it("a stage is one battle, a boss stage two (with a level up)", () => {
    for (const w of MAP_WORLDS) {
      for (const stage of MAP_STAGES.filter((s) => s.world === w)) {
        const setup: QuestSetup = {
          seed: 11,
          difficulty: questDifficultyFor(w.level),
          party: buildParty([{ uid: "me", name: "Ann", cls: "knight" }]),
          stage: {
            id: stage.id,
            land: w.land,
            ...(stage.boss ? { boss: stage.boss } : {}),
          },
        };
        const s = play(setup);
        expect(s.battles, stage.id).toBe(stage.boss ? 2 : 1);
        expect(s.won, stage.id).toBe(true);
        expect(s.land).toBe(w.land);
        if (stage.boss) {
          expect(s.events.some((e) => e.type === "levelup")).toBe(true);
          const last = s.events.filter((e) => e.type === "battle").pop();
          expect(
            last?.type === "battle" && last.monsters.some((m) => m.boss),
          ).toBe(true);
        } else {
          // no land vote, no journey stops
          expect(s.events.some((e) => e.type === "journey")).toBe(false);
        }
      }
    }
  });

  it("stars: lost 0, someone down 1, all standing 2, healthy 3", () => {
    const h = (hp: number): HeroState =>
      ({ hp, maxHp: 100 }) as unknown as HeroState;
    expect(stageStars(false, [h(100)])).toBe(0);
    expect(stageStars(true, [h(100), h(0)])).toBe(1);
    expect(stageStars(true, [h(30), h(40)])).toBe(2);
    expect(stageStars(true, [h(80), h(60)])).toBe(3);
  });

  it("server pays chests once: first clear and first 3 stars", () => {
    expect(questMapStageLessons("home-ring")).toEqual(["home-ring"]);
    expect(questMapStageLessons("top-row-boss")).toEqual(
      QUEST_MAP_GROUPS["top-row"],
    );
    expect(questMapStageLessons("punctuation-1")).toBeUndefined();
    expect(questMapPayout("home-ring", 0, 1)).toBe(MAP_CHEST.clear);
    expect(questMapPayout("home-ring", 0, 3)).toBe(
      MAP_CHEST.clear + MAP_CHEST.stars,
    );
    expect(questMapPayout("home-ring", 1, 2)).toBe(0);
    expect(questMapPayout("home-ring", 2, 3)).toBe(MAP_CHEST.stars);
    expect(questMapPayout("home-row-boss", 0, 3)).toBe(
      MAP_CHEST.bossClear + MAP_CHEST.bossStars,
    );
  });
});
