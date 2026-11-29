import { describe, expect, it } from "vitest";

import {
  buildCrew,
  defaultRoute,
  FLY_MS,
  powerCost,
  powerId,
  RARE_PETS,
  routeOf,
  routeOptions,
  shipDifficultyFor,
  ShipFacts,
  ShipSetup,
  shipTasks,
  shipView,
  shipZones,
  START_HP,
  Task,
} from "../../src/ts/games/rescue-ship/ship-rules";

const solo = (seed = 4, upgrades?: ShipSetup["upgrades"]): ShipSetup => ({
  seed,
  difficulty: shipDifficultyFor("Easy"),
  crew: buildCrew([{ uid: "me", name: "Ann" }]),
  captain: "me",
  ...(upgrades ? { upgrades } : {}),
});
const tasksOf = (setup: ShipSetup, facts?: ShipFacts): Task[] =>
  shipTasks(setup.seed, setup.difficulty, {
    captain: setup.captain !== undefined,
    ...(facts ? { route: routeOf(setup, facts) } : {}),
    ...(setup.upgrades ? { upgrades: setup.upgrades } : {}),
  });
/** The captain finishes every job (not votes / shop) 1.5 s in. */
function busy(setup: ShipSetup, until = Infinity): ShipFacts {
  const facts: ShipFacts = { startAt: 0, done: {}, hands: {} };
  for (const task of tasksOf(setup)) {
    if (task.at > until) continue;
    if (task.kind === "hands") facts.hands[task.id] = { me: task.at + 1500 };
    else if (task.kind !== "vote" && task.kind !== "shop") {
      facts.done[task.id] = { by: "me", at: task.at + 1500 };
    }
  }
  return facts;
}

describe("rescue ship powers, route and shop", () => {
  it("a power needs a full meter; jobs fill it", () => {
    const setup = solo();
    const empty: ShipFacts = {
      startAt: 0,
      done: { [powerId(0, "mega", 0)]: { by: "me", at: 3000 } },
      hands: {},
    };
    const early = shipView(setup, tasksOf(setup), empty, 5000);
    expect(early.events.some((e) => e.kind === "power")).toBe(false);

    const facts = busy(setup, 40_000);
    const before = shipView(setup, tasksOf(setup), facts, 40_000);
    expect(before.meters.me).toBeGreaterThanOrEqual(powerCost(setup));
    facts.done[powerId(0, "mega", 0)] = { by: "me", at: 40_500 };
    const after = shipView(setup, tasksOf(setup), facts, 41_000);
    expect(after.events.some((e) => e.kind === "power")).toBe(true);
    expect(after.meters.me).toBe((before.meters.me ?? 0) - powerCost(setup));
    expect(after.shield).toBeGreaterThanOrEqual(99);
    expect(after.megaLeft).toBe(3);
    expect(after.stats.me?.powers).toBe(1);
  });

  it("the drone fixes broken parts and the beam pulls in pets", () => {
    const setup = solo(9);
    const tasks = tasksOf(setup);
    const facts = busy(setup, 30_000);
    // charge, then fire both powers at once
    const at = 60_000;
    facts.done[powerId(0, "drone", 0)] = { by: "me", at };
    const v1 = shipView(setup, tasks, facts, at + 10);
    expect(v1.broken).toHaveLength(0);
    // two different powers close together on the captain = Hyper Jump
    const more = busy(setup, 100_000);
    more.done[powerId(0, "beam", 1)] = { by: "me", at: 95_000 };
    more.done[powerId(0, "warp", 2)] = { by: "me", at: 100_500 };
    const v2 = shipView(setup, tasks, more, 101_000);
    expect(v2.events.filter((e) => e.kind === "power").length).toBe(2);
    expect(v2.events.some((e) => e.kind === "hyper")).toBe(true);
  });

  it("votes pick the next zone; no votes = the first option", () => {
    const setup = solo(12);
    const route = defaultRoute(12);
    expect(new Set(route).size).toBe(3);
    const options = routeOptions(12, 0, route.slice(0, 1));
    expect(options[0]).toBe(route[1]);
    const facts: ShipFacts = {
      startAt: 0,
      done: { v010: { by: "me", at: FLY_MS - 12_000 } },
      hands: {},
    };
    const picked = routeOf(setup, facts);
    expect(picked[1]).toBe(options[1]);
    // the zones and their tasks follow the vote; zone 1 tasks don't change
    const zones = shipZones(12, picked);
    expect(zones[1]?.kind).toBe(options[1]);
    const a = shipTasks(12, setup.difficulty, { route }).filter((t) =>
      t.id.startsWith("p0"),
    );
    const b = shipTasks(12, setup.difficulty, { route: picked }).filter((t) =>
      t.id.startsWith("p0"),
    );
    expect(b).toEqual(a);
    // a vote after the stop closes doesn't count
    const late: ShipFacts = {
      startAt: 0,
      done: { v010: { by: "me", at: FLY_MS - 1000 } },
      hands: {},
    };
    expect(routeOf(setup, late)[1]).toBe(options[0]);
  });

  it("stardust buys a repair kit at the stop, only if you have enough", () => {
    const setup = solo(5);
    const facts = busy(setup, FLY_MS);
    const shop = tasksOf(setup).find((t) => t.id === "k00");
    expect(shop?.item).toBe("repair");
    const at = (shop?.at ?? 0) + 1000;
    const rich = shipView(setup, tasksOf(setup), facts, at);
    expect(rich.stardust).toBeGreaterThan(12);
    facts.done.k00 = { by: "me", at };
    const after = shipView(setup, tasksOf(setup), facts, at + 10);
    expect(after.bought.has("k00")).toBe(true);
    expect(after.stardust).toBe(rich.stardust - 12);
    // broke: no stardust, no buy
    const poor: ShipFacts = {
      startAt: 0,
      done: { k00: { by: "me", at } },
      hands: {},
    };
    expect(shipView(setup, tasksOf(setup), poor, at + 10).bought.size).toBe(0);
  });

  it("rare pets show up in their own zone; upgrades work", () => {
    let rares = 0;
    for (let seed = 1; seed < 40; seed++) {
      const setup = solo(seed);
      const zones = shipZones(seed);
      for (const t of tasksOf(setup).filter((x) => x.rare === true)) {
        const z = zones.find((zz) => t.at >= zz.start && t.at < zz.end);
        expect(t.pet).toBe(RARE_PETS[z?.kind as keyof typeof RARE_PETS]);
        rares++;
      }
    }
    expect(rares).toBeGreaterThan(5);
    const hull = solo(3, ["hull", "cell"]);
    const v = shipView(
      hull,
      tasksOf(hull),
      { startAt: 0, done: {}, hands: {} },
      0,
    );
    expect(v.maxHp).toBe(START_HP + 2);
    expect(powerCost(hull)).toBe(powerCost(solo(3)) - 1);
  });
});

describe("rescue ship hangar", () => {
  it("hangar items match the server catalog", async () => {
    const { CATALOGS } = await import("../../../api/_lib/catalogs");
    const { HANGAR_ITEMS } =
      await import("../../src/ts/games/rescue-ship/ship-hangar");
    expect(Object.keys(CATALOGS.shipHangar).sort()).toEqual(
      HANGAR_ITEMS.map((i) => i.id).sort(),
    );
    for (const item of HANGAR_ITEMS) {
      expect(CATALOGS.shipHangar[item.id]?.price, item.id).toBe(item.price);
      expect(CATALOGS.shipHangar[item.id]?.requiresLessonGroup, item.id).toBe(
        item.requires,
      );
    }
  });
});

describe("rescue ship galaxy, daily and collection", () => {
  it("galaxy sectors and pet rows match the server", async () => {
    const rules = await import("../../src/ts/games/rescue-ship/ship-rules");
    const server = await import("../../../api/_lib/ship-galaxy");
    const quest = await import("../../../api/_lib/quest-map");
    expect(
      Object.fromEntries(rules.GALAXY.map((g) => [g.id, g.requires])),
    ).toEqual(server.SHIP_GALAXY_REQUIRES);
    for (const g of rules.GALAXY) {
      expect(quest.QUEST_MAP_GROUPS[g.requires], g.id).toBeDefined();
    }
    expect(rules.GALAXY_CHEST).toEqual(server.SHIP_GALAXY_CHEST);
    expect(server.SHIP_COLLECTION_ROWS.common?.pets).toEqual(rules.PET_KINDS);
    expect(server.SHIP_COLLECTION_ROWS.rare?.pets.sort()).toEqual(
      Object.values(rules.RARE_PETS).sort(),
    );
    expect(server.shipGalaxyPayout(0, 3)).toBe(25);
    expect(server.shipGalaxyPayout(1, 2)).toBe(0);
    expect(server.shipGalaxyPayout(2, 3)).toBe(10);
  });

  it("a sector / daily run starts in its zone and meets its visitor", async () => {
    const rules = await import("../../src/ts/games/rescue-ship/ship-rules");
    const plan = rules.dailyShipPlan(20_000);
    expect(rules.dailyShipPlan(20_000)).toEqual(plan);
    const sector = rules.GALAXY[2];
    if (sector === undefined) throw new Error("no sector");
    const setup = {
      ...solo(77),
      firstZone: sector.firstZone,
      boss: sector.boss,
    };
    const facts: ShipFacts = { startAt: 0, done: {}, hands: {} };
    const v = shipView(setup, tasksOf(setup, facts), facts, 1000);
    expect(v.zones[0]?.kind).toBe(sector.firstZone);
    expect(v.zones[3]?.name).toBe(rules.BOSS_INFO[sector.boss].name);
    expect(new Set(v.route).size).toBe(3);
    // every visitor can turn up in a free flight
    const seen = new Set(
      Array.from({ length: 200 }, (_, i) => rules.shipBoss(i)),
    );
    expect(seen.size).toBe(rules.BOSS_KINDS.length);
  });
});
