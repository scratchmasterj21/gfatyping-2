import { describe, expect, it } from "vitest";

import { ZOO_INFO, ZOO_SPECIES } from "../../src/ts/games/zoo/zoo-animals";
import {
  favouriteFoods,
  HABITAT_INFO,
  moodLine,
  ZOO_FACTS,
} from "../../src/ts/games/zoo/zoo-home";

describe("zoo pen visits", () => {
  it("every animal has a fact, a home and favourite foods", () => {
    for (const s of ZOO_SPECIES) {
      expect(ZOO_FACTS[s].length).toBeGreaterThan(10);
      expect(HABITAT_INFO[ZOO_INFO[s].habitat].name).not.toBe("");
      expect(favouriteFoods(s).length).toBeGreaterThan(0);
    }
  });

  it("the mood line follows the animal's care", () => {
    expect(moodLine({ mood: "waiting", bubble: "fa-carrot" })).toMatch(
      /hungry/,
    );
    expect(moodLine({ mood: "happy", dirty: true })).toMatch(/bath/);
    expect(moodLine({ mood: "happy" })).toMatch(/happy/);
  });
});
