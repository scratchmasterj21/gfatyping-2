export type MonsterKind =
  | "slime"
  | "imp"
  | "guardian"
  | "bat"
  | "golem"
  | "mimic"
  | "ghost";
export const MONSTER_KINDS: MonsterKind[] = [
  "slime",
  "imp",
  "guardian",
  "bat",
  "golem",
  "mimic",
  "ghost",
];
export type WaveAppearance = {
  name: string;
  floorIndex: number;
  tier: number;
  monsters: { name: string; kind: MonsterKind }[];
};

/** Each floor: 3 classic monsters, then the floor's own special one. */
export const FLOORS = [
  {
    name: "Moss Grove",
    creatures: ["Moss Slime", "Forest Imp", "Gate Guardian", "Leaf Bat"],
    kinds: ["slime", "imp", "guardian", "bat"],
  },
  {
    name: "Crystal Hollow",
    creatures: ["Crystal Slime", "Cave Imp", "Gem Guardian", "Crystal Golem"],
    kinds: ["slime", "imp", "guardian", "golem"],
  },
  {
    name: "Ember Trail",
    creatures: ["Ember Slime", "Ash Imp", "Flame Guardian", "Ember Mimic"],
    kinds: ["slime", "imp", "guardian", "mimic"],
  },
  {
    name: "Moonlit Ruins",
    creatures: ["Moon Slime", "Shade Imp", "Rune Guardian", "Moon Ghost"],
    kinds: ["slime", "imp", "guardian", "ghost"],
  },
] as const satisfies readonly {
  name: string;
  creatures: readonly string[];
  kinds: readonly MonsterKind[];
}[];

export function appearanceForWave(wave: number): WaveAppearance {
  const safeWave = Math.max(1, Math.floor(wave));
  const floorIndex = (safeWave - 1) % FLOORS.length;
  const tier = Math.floor((safeWave - 1) / FLOORS.length);
  const floor = FLOORS[floorIndex] ?? FLOORS[0];
  return {
    name: tier === 0 ? floor.name : `${floor.name} · Depth ${tier + 1}`,
    floorIndex,
    tier,
    monsters: floor.creatures.map((name, index) => ({
      name: tier === 0 ? name : `Deep ${name}`,
      kind: floor.kinds[index] ?? "slime",
    })),
  };
}

/** One floor as it looks on the quest map (no depth). */
export function areaAppearance(area: number): WaveAppearance {
  const floorIndex = Math.max(0, Math.min(FLOORS.length - 1, area));
  const floor = FLOORS[floorIndex] ?? FLOORS[0];
  return {
    name: floor.name,
    floorIndex,
    tier: 0,
    monsters: floor.creatures.map((name, index) => ({
      name,
      kind: floor.kinds[index] ?? "slime",
    })),
  };
}
