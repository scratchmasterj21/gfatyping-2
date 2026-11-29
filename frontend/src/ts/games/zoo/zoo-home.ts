import { ZooHabitat, ZOO_INFO, ZooSpecies } from "./zoo-animals";

/**
 * Pen visits: a close-up of one animal in a bigger home made for it.
 * Words for the info card (the 3D home is three/ZooHome3D.tsx).
 */

export const HABITAT_INFO: Record<
  ZooHabitat,
  { name: string; emoji: string; sky: string; ground: string }
> = {
  grass: { name: "Meadow", emoji: "🌼", sky: "sky", ground: "grass" },
  farm: { name: "Farm", emoji: "🌾", sky: "sky", ground: "tan" },
  jungle: { name: "Jungle", emoji: "🌴", sky: "mint", ground: "frog" },
  savanna: { name: "Savanna", emoji: "🌅", sky: "sunset", ground: "tan" },
  ice: { name: "Ice Land", emoji: "🧊", sky: "sky", ground: "cloud" },
};

/** One fun fact per animal (plain words for young readers). */
export const ZOO_FACTS: Record<ZooSpecies, string> = {
  rabbit: "Rabbits can turn their ears to listen in two ways at once!",
  chick: "A chick can peep to its mom before it even hatches!",
  goat: "Goats love to climb - some can even climb trees!",
  duck: "Ducks have waterproof feathers, so they stay dry in a pond.",
  pig: "Pigs roll in mud to keep cool on hot days.",
  monkey: "Monkeys can hold on with their tails, like an extra hand.",
  parrot: "Some parrots can learn to say lots of words!",
  giraffe: "A giraffe's tongue is about as long as your arm!",
  zebra: "Every zebra has its own stripes - no two are the same.",
  elephant: "Elephants use their trunks to drink, smell and say hello.",
  lion: "A lion's roar can be heard from very far away.",
  penguin: "Penguins can't fly, but they are super fast swimmers.",
  panda: "Pandas spend about half of every day eating bamboo!",
};

/** What the animal is doing, for the info card. */
export function moodLine(look: {
  mood: string;
  dirty?: boolean;
  bubble?: string;
}): string {
  if (look.bubble === "fa-carrot" || look.mood === "waiting") {
    return "is hungry - feed your animals today!";
  }
  if (look.dirty === true) return "is a bit muddy - time for a bath!";
  if (look.mood === "sleepy") return "is sleepy.";
  if (look.mood === "sad") return "feels a little sad.";
  return "is happy and playing!";
}

/** Favourite foods to show (the one-word ones). */
export const favouriteFoods = (s: ZooSpecies): string[] =>
  ZOO_INFO[s].food[1].slice(0, 3);
