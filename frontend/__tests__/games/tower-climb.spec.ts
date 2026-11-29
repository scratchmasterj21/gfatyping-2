import { describe, expect, it } from "vitest";

import {
  dailyTowerSeed,
  initialTower,
  isWobblyFloor,
  lastCheckpoint,
  longWords,
  stageGoal,
  stageGoals,
  stageTarget,
  TOWER_STAGES,
  towerAccuracy,
  towerOnTypo,
  towerStage,
  towerStageStars,
  TowerState,
} from "../../src/ts/games/tower-climb/tower-rules";

const at = (floor: number, extra: Partial<TowerState> = {}): TowerState => ({
  ...initialTower(),
  floor,
  highest: floor,
  ...extra,
});

const slide = (s: TowerState, floors: number, cracks = 3) => {
  let r = towerOnTypo(s, floors, cracks);
  for (let i = 1; i < cracks; i++) r = towerOnTypo(r.state, floors, cracks);
  return r;
};

describe("tower checkpoints", () => {
  it("finds the last checkpoint", () => {
    expect(lastCheckpoint(0)).toBe(0);
    expect(lastCheckpoint(9)).toBe(0);
    expect(lastCheckpoint(10)).toBe(10);
    expect(lastCheckpoint(27)).toBe(20);
  });

  it("never slides below the last checkpoint", () => {
    const r = slide(at(12), 3);
    expect(r.slid).toBe(true);
    expect(r.saved).toBe(true);
    expect(r.state.floor).toBe(10);
    expect(r.state.slides).toBe(1);
    const onLedge = slide(at(10), 3);
    expect(onLedge.state.floor).toBe(10);
  });

  it("slides normally above the checkpoint", () => {
    const r = slide(at(15), 2);
    expect(r.state.floor).toBe(13);
    expect(r.saved).toBe(false);
  });

  it("uses fewer cracks when asked", () => {
    const one = towerOnTypo(at(5), 1, 2);
    expect(one.slid).toBe(false);
    const two = towerOnTypo(one.state, 1, 2);
    expect(two.slid).toBe(true);
    expect(two.state.floor).toBe(4);
  });
});

describe("tower stages", () => {
  it("has 10 stages with rising targets", () => {
    expect(TOWER_STAGES).toHaveLength(10);
    for (let i = 1; i < TOWER_STAGES.length; i++) {
      expect(TOWER_STAGES[i]!.floors60).toBeGreaterThan(
        TOWER_STAGES[i - 1]!.floors60,
      );
    }
    expect(towerStage(null)).toBeUndefined();
    expect(towerStage(3)?.wobbly).toBe(true);
  });

  it("scales the target to the round length", () => {
    const s = towerStage(1)!;
    expect(stageTarget(s, 60)).toBe(6);
    expect(stageTarget(s, 90)).toBe(9);
    expect(stageTarget(s, 45)).toBe(5);
    expect(stageGoal(towerStage(4)!)).toContain("2 cracks");
  });

  it("gives stars for target, accuracy and no slides", () => {
    expect(towerStageStars(at(5, { words: 5 }), 6)).toBe(0);
    expect(towerStageStars(at(6, { words: 6, typos: 3 }), 6)).toBe(1);
    expect(towerStageStars(at(6, { words: 10, typos: 1, slides: 1 }), 6)).toBe(
      2,
    );
    expect(towerStageStars(at(8, { words: 10 }), 6)).toBe(3);
    expect(stageGoals(at(8, { words: 10 }), 6).every((g) => g.met)).toBe(true);
    expect(towerAccuracy(at(0))).toBe(0);
    expect(towerAccuracy(at(3, { words: 9, typos: 1 }))).toBe(90);
  });

  it("puts long words on wobbly floors", () => {
    expect(isWobblyFloor(0)).toBe(false);
    expect(isWobblyFloor(5)).toBe(true);
    expect(isWobblyFloor(7)).toBe(false);
    expect(
      longWords(["a", "cat", "dog", "jump", "rabbit", "tap", "key", "sun"]),
    ).toEqual(["rabbit", "jump"]);
    expect(longWords(["hi"])).toEqual(["hi"]);
  });
});

describe("daily climb", () => {
  it("has a fixed seed per day", () => {
    expect(dailyTowerSeed(100)).toBe(dailyTowerSeed(100));
    expect(dailyTowerSeed(100)).not.toBe(dailyTowerSeed(101));
  });
});
