import { JSX } from "solid-js";

/**
 * Battle effects (fire, slashes, sparkles, shields...) drawn with plain
 * shapes and CSS animations. Each one is a list of particles placed on the
 * centre of the hero / monster it lands on.
 */

export type FxKind =
  | "fire"
  | "slash"
  | "bigslash"
  | "heal"
  | "shield"
  | "water"
  | "claw"
  | "spore"
  | "rock"
  | "ice"
  | "poison"
  | "spooky"
  | "laser"
  | "vine"
  | "charge"
  | "thunder"
  | "holy"
  // hero skills with their own look
  | "arrows"
  | "mark"
  | "flurry"
  | "iaido"
  | "cleave"
  | "sneak"
  | "skyjump"
  | "notes"
  | "bless"
  | "grenade"
  | "spirit"
  | "bullet"
  | "chain"
  | "totem"
  // super moves
  | "tornado"
  | "megaimpact"
  | "bolt"
  | "pillar"
  | "frost"
  | "hearts"
  | "dome"
  | "eruption"
  | "petals"
  | "wolf"
  | "moon"
  | "clone"
  | "pin"
  | "comet"
  | "rage"
  | "shout"
  | "bear"
  | "zen"
  | "bloom"
  | "feathers"
  | "smoke"
  | "stars"
  | "zzz"
  | "megabomb";

export type FlashKind = "fire" | "rock" | "water" | "spore" | "ice" | "laser";

export type Particle = {
  class: string;
  style: JSX.CSSProperties;
  text?: string;
};

const BASE =
  "pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2";

/** Which effect a move makes. */
export function fxForMove(move: string, heroActor: boolean): FxKind {
  switch (move) {
    case "Arrow Volley":
      return "arrows";
    case "Hunter's Mark":
      return "mark";
    case "Flurry":
      return "flurry";
    case "Iaido Slash":
      return "iaido";
    case "Cleave":
      return "cleave";
    case "Sneak Attack":
      return "sneak";
    case "Sky Jump":
      return "skyjump";
    case "Cheer Song":
      return "notes";
    case "Bless":
      return "bless";
    case "Grenade":
      return "grenade";
    case "Summon Spirit":
    case "Spirit Pounce":
      return "spirit";
    case "Turret Shot":
      return "bullet";
    case "Chain Lightning":
      return "chain";
    case "Healing Totem":
      return "totem";
    case "Fire Storm":
    case "Wisp Flame":
    case "Fox Fire":
    case "Meteor":
    case "Phoenix":
    case "Fire Breath":
    case "Inferno":
    case "Sky Dive":
      return "fire";
    case "Snowball":
    case "Snowstorm":
    case "Ice Shard":
    case "Blizzard":
    case "Freeze":
    case "Howl":
      return "ice";
    case "Poison Bite":
    case "Sting":
      return "poison";
    case "Spooky Touch":
    case "Spooky Glow":
    case "Shadow Swipe":
      return "spooky";
    case "Thunder Croak":
    case "Laser Beam":
    case "Mega Laser":
    case "Zap":
      return "laser";
    case "Vine Whip":
    case "Thorn Storm":
      return "vine";
    case "Charge Up":
    case "Fly Up":
      return "charge";
    case "Root Quake":
    case "Drill Bash":
    case "Canyon Quake":
    case "Roll Over":
    case "Banana Bonk":
    case "Wild Stampede":
    case "Shell Bash":
    case "Titan":
    case "Mega Smash":
    case "Bone Toss":
      return "rock";
    case "Power Strike":
    case "Rusty Sword":
    case "Whirlwind":
    case "Mighty Blow":
      return "bigslash";
    case "Ice Storm":
      return "ice";
    case "Thunder":
    case "Thunderclap":
    case "Storm Call":
    case "Storm Dive":
      return "thunder";
    case "Tusk Bash":
    case "Thunder Palm":
      return "bigslash";
    case "Totem Pulse":
      return "heal";
    case "Dust Swirl":
      return "charge";
    case "Holy Light":
    case "Smite":
    case "Judgement":
      return "holy";
    case "Holy Aura":
      return "charge";
    case "Royal Roar":
      return "spooky";
    case "Group Heal":
      return "heal";
    case "Shield Wall":
      return "shield";
    case "Earth Slam":
      return "rock";
    case "Heal":
    case "Wake Up":
    case "Potion":
      return "heal";
    case "Protect":
    case "Defend":
      return "shield";
    case "Slime Splash":
    case "Mega Splash":
      return "water";
    case "Wing Flap":
    case "Screech":
    case "Double Bite":
    case "Tongue Lash":
    case "Pinch":
    case "Angry Sting":
    case "Snap":
    case "Gust Slash":
    case "Chomp":
    case "Sneaky Swipe":
      return "claw";
    case "Spore Puff":
    case "Spore Cloud":
      return "spore";
    case "Rock Smash":
    case "Earthquake":
      return "rock";
    default:
      return heroActor ? "slash" : "claw";
  }
}

/** Big moves that hit everyone also tint the whole battlefield. */
export function flashFor(kind: FxKind): FlashKind | null {
  switch (kind) {
    case "fire":
    case "rock":
    case "water":
    case "spore":
    case "ice":
    case "laser":
      return kind;
    case "thunder":
      return "laser";
    default:
      return null;
  }
}

export const FLASH_CLASS: Record<FlashKind, string> = {
  fire: "bg-game-orange",
  rock: "bg-game-brown",
  water: "bg-game-blue",
  spore: "bg-game-purple",
  ice: "bg-game-sky",
  laser: "bg-game-red",
};

const delay = (s: number): string => `${s.toFixed(2)}s`;

/** Things falling in from above, from the attacker's side. */
function falling(
  count: number,
  shape: string,
  fromRight: boolean,
  spin = false,
): Particle[] {
  const side = fromRight ? 1 : -1;
  return Array.from({ length: count }, (_, i) => ({
    class: `${BASE} ${shape} animate-quest-fly`,
    style: {
      "--fx-x0": `${side * (50 + ((i * 37) % 70))}px`,
      "--fx-y0": `${-110 - ((i * 23) % 50)}px`,
      "--fx-r": spin ? `${180 + i * 90}deg` : "0deg",
      "margin-left": `${((i * 29) % 40) - 20}px`,
      "margin-top": `${((i * 17) % 24) - 12}px`,
      "animation-delay": delay((i * 0.12) / Math.max(1, count - 1)),
    } as JSX.CSSProperties,
  }));
}

/** Bits flying out from the centre. */
function spray(
  count: number,
  shape: string,
  start: number,
  reach = 55,
): Particle[] {
  return Array.from({ length: count }, (_, i) => {
    const a = (i / count) * Math.PI * 2 + 0.4;
    const r = reach * (0.7 + ((i * 13) % 10) / 20);
    return {
      class: `${BASE} ${shape} animate-quest-spray`,
      style: {
        "--fx-x": `${Math.round(Math.cos(a) * r)}px`,
        "--fx-y": `${Math.round(Math.sin(a) * r)}px`,
        "animation-delay": delay(start + (i % 3) * 0.03),
      } as JSX.CSSProperties,
    };
  });
}

/** Bits floating up. */
function rising(count: number, shapes: string[], spread = 50): Particle[] {
  return Array.from({ length: count }, (_, i) => ({
    class: `${BASE} ${shapes[i % shapes.length] ?? ""} animate-quest-rise`,
    style: {
      "--fx-x": `${((i * 41) % (spread * 2)) - spread}px`,
      "animation-delay": delay((i * 0.06) % 0.4),
    } as JSX.CSSProperties,
  }));
}

function ring(shape: string, start: number): Particle {
  return {
    class: `${BASE} ${shape} animate-quest-ring`,
    style: { "animation-delay": delay(start) },
  };
}

function slashes(
  count: number,
  shape: string,
  angles: number[],
  gap = 0,
): Particle[] {
  return Array.from({ length: count }, (_, i) => ({
    class: `${BASE} ${shape} animate-quest-slash`,
    style: {
      rotate: `${angles[i % angles.length] ?? -35}deg`,
      "margin-top": `${(i - (count - 1) / 2) * gap}px`,
      "animation-delay": delay(0.22 + i * 0.07),
    },
  }));
}

const FIREBALL =
  "h-8 w-8 rounded-full bg-radial from-game-yellow via-game-orange to-game-red shadow-[0_0_14px_var(--color-game-orange)]";
const EMBER = "h-2 w-2 rounded-full bg-game-yellow";
const EMBER_RED = "h-2.5 w-2.5 rounded-full bg-game-orange";
const SLASH =
  "h-1.5 w-32 rounded-full bg-linear-to-r from-transparent via-game-cream to-transparent shadow-[0_0_10px_var(--color-game-cream)]";
const GOLD_SLASH =
  "h-2 w-40 rounded-full bg-linear-to-r from-transparent via-game-yellow to-transparent shadow-[0_0_14px_var(--color-game-yellow)]";
const CLAW =
  "h-1 w-24 rounded-full bg-linear-to-r from-transparent via-game-red to-transparent shadow-[0_0_8px_var(--color-game-red)]";
const CLAW_PURPLE =
  "h-1.5 w-28 rounded-full bg-linear-to-r from-transparent via-game-purple to-transparent shadow-[0_0_10px_var(--color-game-purple)]";

/** Rocks / bits shooting up out of the ground. */
function erupting(count: number, shape: string, start: number): Particle[] {
  return Array.from({ length: count }, (_, i) => ({
    class: `${BASE} ${shape} animate-quest-erupt`,
    style: {
      "--fx-x": `${((i * 37) % 120) - 60}px`,
      "animation-delay": delay(start + (i % 4) * 0.05),
    } as JSX.CSSProperties,
  }));
}

/** From the target up to the top of the battlefield. */
const COLUMN =
  "pointer-events-none absolute bottom-1/2 left-1/2 h-[100cqh] -translate-x-1/2 origin-bottom";
const BOLT_SHAPE =
  "[clip-path:polygon(45%_0,75%_0,55%_38%,85%_38%,30%_100%,45%_58%,15%_58%)]";

const ARROW =
  "h-1.5 w-16 rounded-full bg-linear-to-r from-game-cream via-game-brown to-game-brown-dark shadow-[0_0_6px_var(--color-game-cream)]";

/** Things shot in flat from the attacker's side (arrows, stars, bullets). */
function shot(
  count: number,
  shape: string,
  fromRight: boolean,
  text?: string,
  spin = false,
): Particle[] {
  const side = fromRight ? 1 : -1;
  return Array.from({ length: count }, (_, i) => ({
    class: `${BASE} ${shape} animate-quest-fly`,
    style: {
      "--fx-x0": `${side * (170 + ((i * 41) % 60))}px`,
      "--fx-y0": `${-20 - ((i * 19) % 40)}px`,
      "--fx-r": spin ? `${-360 - i * 90}deg` : "0deg",
      "margin-left": `${((i * 23) % 30) - 15}px`,
      "margin-top": `${((i * 31) % 36) - 18}px`,
      "animation-delay": delay(i * 0.07),
    } as JSX.CSSProperties,
    text,
  }));
}

/** Emoji floating up. */
const emojiRise = (count: number, list: string[], spread = 50): Particle[] =>
  rising(count, ["text-2xl"], spread).map((p, i) => ({
    ...p,
    text: list[i % list.length],
  }));

/** One emoji that pops up big over the target's head and fades. */
const pop = (
  text: string,
  size: string,
  start = 0.2,
  lift = "-3.5rem",
): Particle => ({
  class: `${BASE} ${size} drop-shadow-[0_0_6px_var(--color-game-cream)] animate-quest-bubble`,
  style: { "animation-delay": delay(start), "margin-top": lift },
  text,
});

/** Lines drawn one after another (not all at once like slashes()). */
function strokes(
  shape: string,
  angles: number[],
  start: number,
  step: number,
): Particle[] {
  return angles.map((a, i) => ({
    class: `${BASE} ${shape} animate-quest-slash`,
    style: { rotate: `${a}deg`, "animation-delay": delay(start + i * step) },
  }));
}

export function fxParticles(kind: FxKind, fromRight: boolean): Particle[] {
  switch (kind) {
    case "arrows":
      return [
        ...shot(5, ARROW, fromRight),
        ring("h-12 w-12 rounded-full border-4 border-game-cream", 0.4),
        ...spray(6, "h-2 w-1 rounded-sm bg-game-brown", 0.42, 40),
      ];
    case "mark":
      return [
        ...shot(1, ARROW, fromRight),
        {
          class: `${BASE} h-24 w-24 rounded-full border-[6px] border-dashed border-game-red shadow-[0_0_12px_var(--color-game-red)] animate-quest-reticle`,
          style: { "animation-delay": delay(0.3) },
        },
        {
          class: `${BASE} h-10 w-10 rounded-full border-4 border-game-red animate-quest-reticle`,
          style: { "animation-delay": delay(0.36) },
        },
        ...[0, 90].map((a) => ({
          class: `${BASE} h-1 w-32 rounded-full bg-game-red animate-quest-bubble`,
          style: { rotate: `${a}deg`, "animation-delay": delay(0.34) },
        })),
        ring("h-10 w-10 rounded-full bg-game-red/60", 0.4),
      ];
    case "flurry":
      return [
        ...strokes(SLASH, [-20], 0.2, 0),
        ring("h-12 w-12 rounded-full border-4 border-game-cream", 0.24),
        ...spray(5, "h-2 w-2 rounded-full bg-game-cream", 0.26, 40),
        ...strokes(GOLD_SLASH, [25], 0.46, 0),
        ring("h-16 w-16 rounded-full border-4 border-game-yellow", 0.5),
        ...spray(7, "h-2 w-2 rotate-45 bg-game-yellow", 0.52, 55),
      ];
    case "iaido":
      return [
        ...strokes(
          "h-1 w-64 rounded-full bg-linear-to-r from-transparent via-game-cream to-transparent shadow-[0_0_14px_var(--color-game-cream)]",
          [-8],
          0.3,
          0,
        ),
        ...strokes(
          "h-2.5 w-56 rounded-full bg-linear-to-r from-transparent via-game-yellow to-transparent",
          [-8],
          0.36,
          0,
        ),
        ring(
          "h-16 w-16 rounded-full bg-radial from-game-cream to-transparent",
          0.42,
        ),
        ...spray(10, "h-1.5 w-3 rounded-full bg-game-yellow", 0.44, 70),
      ];
    case "cleave":
      return [
        {
          class: `${BASE} h-20 w-40 rounded-[50%] border-t-8 border-game-red shadow-[0_-6px_14px_var(--color-game-red)] animate-quest-slash`,
          style: { rotate: "-15deg", "animation-delay": delay(0.28) },
        },
        ring("h-16 w-16 rounded-full border-4 border-game-orange", 0.38),
        ...spray(9, "h-2 w-2 rotate-45 bg-game-red", 0.4, 65),
      ];
    case "sneak":
      return [
        ...spray(5, "h-8 w-8 rounded-full bg-game-ink/60 blur-sm", 0.05, 30),
        ...strokes(CLAW_PURPLE, [-45, 45], 0.28, 0.08),
        ring("h-14 w-14 rounded-full border-4 border-game-purple", 0.38),
        ...spray(6, "h-2 w-2 rounded-full bg-game-purple", 0.4, 45),
      ];
    case "skyjump":
      return [
        {
          class: `${BASE} h-28 w-2 rounded-full bg-linear-to-b from-transparent via-game-cream to-game-yellow shadow-[0_0_12px_var(--color-game-yellow)] animate-quest-fly`,
          style: {
            "--fx-x0": "0px",
            "--fx-y0": "-170px",
            "animation-delay": delay(0.18),
          } as JSX.CSSProperties,
        },
        ring("h-20 w-20 rounded-full bg-game-tan/60 blur-sm", 0.5),
        ring("h-24 w-24 rounded-full border-4 border-game-yellow", 0.5),
        ...spray(12, "h-2.5 w-2.5 rounded-sm bg-game-tan", 0.52, 75),
      ];
    case "notes":
      return [
        ring("h-20 w-20 rounded-full border-4 border-game-gold", 0.15),
        ...emojiRise(8, ["🎵", "🎶", "✨"], 45),
      ];
    case "bless":
      return [
        {
          class: `${BASE} h-24 w-24 rounded-full border-4 border-game-gold bg-game-gold/20 shadow-[0_0_20px_var(--color-game-gold)] animate-quest-bubble`,
          style: { "animation-delay": delay(0.2) },
        },
        pop("🔔", "text-3xl", 0.1),
        ...rising(8, ["h-2 w-2 rotate-45 bg-game-gold"], 45),
      ];
    case "grenade":
      return [
        ...falling(1, "text-3xl", fromRight, true).map((p) => ({
          ...p,
          text: "💣",
        })),
        ring(
          "h-24 w-24 rounded-full bg-radial from-game-yellow via-game-orange to-transparent",
          0.42,
        ),
        ring("h-28 w-28 rounded-full border-4 border-game-orange", 0.46),
        ...spray(12, EMBER, 0.44, 80),
        ...spray(6, "h-3 w-3 rounded-sm bg-game-grey", 0.46, 60),
      ];
    case "spirit":
      return [
        ...shot(1, "text-3xl", fromRight, "🌟", true),
        ring(
          "h-20 w-20 rounded-full bg-radial from-game-gold/70 to-transparent",
          0.38,
        ),
        ...spray(8, "h-2 w-2 rotate-45 bg-game-gold", 0.4, 55),
      ];
    case "bullet":
      return [
        ...shot(
          4,
          "h-1.5 w-4 rounded-full bg-game-yellow shadow-[0_0_8px_var(--color-game-yellow)]",
          fromRight,
        ),
        ring("h-10 w-10 rounded-full border-4 border-game-yellow", 0.4),
        ...spray(5, "h-1.5 w-1.5 rounded-full bg-game-orange", 0.42, 35),
      ];
    case "chain":
      return [
        {
          class: `${COLUMN} w-14 bg-linear-to-b from-game-cream via-game-cream to-game-sky ${BOLT_SHAPE} animate-quest-bolt`,
          style: { "animation-delay": delay(0.05) },
        },
        ring("h-16 w-16 rounded-full border-4 border-game-sky", 0.2),
        ...spray(8, "h-2 w-2 rotate-45 bg-game-cream", 0.22, 55),
      ];
    case "totem":
      return [
        ring(
          "h-20 w-20 rounded-full bg-radial from-game-green/70 to-transparent",
          0.15,
        ),
        pop("🪶", "text-4xl", 0.1),
        ...rising(8, ["h-2 w-2 rotate-45 bg-game-green"], 40),
      ];
    case "petals":
      return [
        ...falling(8, "h-3 w-2 rounded-full bg-game-pink", fromRight, true),
        ...strokes(SLASH, [-30, 20, -60], 0.3, 0.08),
        ...spray(8, "h-2 w-1.5 rounded-full bg-game-blush", 0.5, 70),
      ];
    case "wolf":
      return [
        ...shot(2, "text-4xl", fromRight, "🐺"),
        ...strokes(CLAW, [-50, -40, -60], 0.4, 0.05),
        ...spray(6, "h-2 w-2 rounded-full bg-game-sky", 0.42, 45),
      ];
    case "moon":
      return [
        pop("🌙", "text-5xl", 0.05),
        ...strokes(
          "h-2 w-72 rounded-full bg-linear-to-r from-transparent via-game-cream to-transparent shadow-[0_0_20px_var(--color-game-cream)]",
          [-30],
          0.45,
          0,
        ),
        ring("h-28 w-28 rounded-full border-4 border-game-cream", 0.5),
        ...spray(12, "h-2 w-2 rotate-45 bg-game-cream", 0.52, 90),
      ];
    case "clone":
      return [
        ...strokes(CLAW_PURPLE, [-40], 0.3, 0),
        ...strokes(CLAW_PURPLE, [40], 0.55, 0),
        ring("h-16 w-16 rounded-full border-4 border-game-purple", 0.35),
        ring("h-24 w-24 rounded-full border-4 border-game-ink", 0.6),
        ...spray(10, "h-2 w-2 rounded-full bg-game-purple", 0.62, 70),
      ];
    case "pin":
      return [
        ...shot(
          1,
          "h-2 w-28 rounded-full bg-linear-to-r from-game-cream via-game-brown to-game-brown shadow-[0_0_8px_var(--color-game-cream)]",
          fromRight,
        ),
        pop("📌", "text-4xl", 0.42, "-1rem"),
        ring("h-24 w-24 rounded-full border-4 border-game-red", 0.42),
        ...spray(8, "h-2 w-1 rounded-sm bg-game-brown", 0.44, 60),
      ];
    case "comet":
      return [
        {
          class: `${BASE} text-5xl animate-quest-fly`,
          style: {
            "--fx-x0": `${fromRight ? 140 : -140}px`,
            "--fx-y0": "-170px",
            "animation-delay": delay(0.1),
          } as JSX.CSSProperties,
          text: "☄️",
        },
        ring(
          "h-28 w-28 rounded-full bg-radial from-game-yellow via-game-orange to-transparent",
          0.45,
        ),
        ...erupting(8, "h-4 w-4 rounded-sm bg-game-brown", 0.48),
        ...spray(12, EMBER, 0.48, 90),
      ];
    case "rage":
      return [
        ring(
          "h-24 w-24 rounded-full bg-radial from-game-red/80 to-transparent",
          0.3,
        ),
        ...slashes(3, CLAW, [-45, 0, 45], 8),
        pop("💢", "text-4xl", 0.35),
        ...spray(12, "h-3 w-3 rounded-sm bg-game-red", 0.38, 90),
      ];
    case "shout":
      return [
        ring("h-16 w-16 rounded-full border-4 border-game-orange", 0.1),
        ring("h-16 w-16 rounded-full border-4 border-game-red", 0.25),
        ring("h-16 w-16 rounded-full border-4 border-game-orange", 0.4),
        pop("😨", "text-3xl", 0.45),
      ];
    case "bear":
      return [
        pop("🐻", "text-6xl", 0.1, "0"),
        ring("h-28 w-28 rounded-full border-4 border-game-brown", 0.3),
        ...rising(8, ["h-2 w-2 rounded-full bg-game-tan"], 50),
      ];
    case "zen":
      return [
        ring(
          "h-28 w-28 rounded-full bg-radial from-game-mint/70 to-transparent",
          0.1,
        ),
        ring("h-20 w-20 rounded-full border-2 border-game-mint", 0.4),
        ...emojiRise(8, ["🍃", "✨"], 45),
      ];
    case "bloom":
      return [
        ring(
          "h-24 w-24 rounded-full bg-radial from-game-green/60 to-transparent",
          0.1,
        ),
        ...emojiRise(9, ["🌸", "🌼", "🌷"], 50),
      ];
    case "feathers":
      return [
        ring("h-24 w-24 rounded-full border-4 border-game-gold", 0.1),
        ...emojiRise(8, ["🪶", "✨"], 50),
      ];
    case "smoke":
      return [
        ...spray(9, "h-10 w-10 rounded-full bg-game-grey/70 blur-sm", 0.05, 45),
        ...rising(6, ["h-6 w-6 rounded-full bg-game-cloud/60 blur-sm"], 40),
      ];
    case "stars":
      return [
        ...shot(4, "text-2xl", fromRight, "✴️", true),
        ring("h-14 w-14 rounded-full border-4 border-game-yellow", 0.4),
        ...spray(6, "h-2 w-2 rotate-45 bg-game-yellow", 0.42, 50),
      ];
    case "zzz":
      return [
        ring("h-16 w-16 rounded-full border-4 border-game-purple", 0.2),
        ...emojiRise(6, ["💤", "🎵"], 40),
      ];
    case "megabomb":
      return [
        ring(
          "h-32 w-32 rounded-full bg-radial from-game-cream via-game-orange to-transparent",
          0.3,
        ),
        ring("h-36 w-36 rounded-full border-8 border-game-orange", 0.36),
        ...erupting(10, "h-4 w-4 rounded-sm bg-game-grey", 0.32),
        ...spray(16, EMBER, 0.34, 110),
      ];
    case "tornado":
      return [
        ...[-36, -18, 0, 18].map((y, i) => ({
          class: `${BASE} h-5 rounded-[50%] border-4 border-game-cream border-b-transparent animate-quest-tornado`,
          style: {
            width: `${44 + i * 14}px`,
            "margin-top": `${y}px`,
            "animation-delay": delay(i * 0.06),
          },
        })),
        ...slashes(3, GOLD_SLASH, [-30, 30, 0], 10),
        ring("h-24 w-24 rounded-full border-4 border-game-cream", 0.35),
        ...spray(10, "h-2 w-2 rotate-45 bg-game-cream", 0.38, 75),
      ];
    case "megaimpact":
      return [
        ring(
          "h-20 w-20 rounded-full bg-radial from-game-cream to-transparent",
          0.32,
        ),
        ring("h-28 w-28 rounded-full border-8 border-game-yellow", 0.34),
        ring("h-36 w-36 rounded-full border-4 border-game-orange", 0.42),
        ...slashes(4, GOLD_SLASH, [0, 45, 90, 135]),
        ...spray(14, "h-3 w-3 rounded-sm bg-game-tan", 0.36, 100),
        ...spray(10, "h-2 w-2 rotate-45 bg-game-yellow", 0.38, 80),
      ];
    case "bolt":
      return [
        {
          class: `${COLUMN} w-36 bg-game-yellow blur-lg ${BOLT_SHAPE} animate-quest-bolt`,
          style: { "animation-delay": delay(0.2) },
        },
        {
          class: `${COLUMN} w-20 bg-linear-to-b from-game-cream via-game-cream to-game-yellow ${BOLT_SHAPE} animate-quest-bolt`,
          style: { "animation-delay": delay(0.2) },
        },
        ring("h-24 w-24 rounded-full border-4 border-game-yellow", 0.34),
        ring(
          "h-16 w-16 rounded-full bg-radial from-game-cream to-transparent",
          0.34,
        ),
        ...spray(14, "h-2 w-2 rotate-45 bg-game-yellow", 0.36, 85),
      ];
    case "pillar":
      return [
        {
          class: `${COLUMN} w-32 bg-game-gold/40 blur-lg animate-quest-beam`,
          style: { "animation-delay": delay(0.05) },
        },
        {
          class: `${COLUMN} w-16 bg-linear-to-t from-game-cream via-game-gold to-transparent animate-quest-beam`,
          style: { "animation-delay": delay(0.05) },
        },
        ring("h-28 w-28 rounded-full border-4 border-game-gold", 0.34),
        ...rising(
          14,
          [
            "h-2.5 w-2.5 rotate-45 bg-game-gold",
            "h-2 w-2 rounded-full bg-game-cream",
          ],
          60,
        ),
      ];
    case "frost":
      return [
        ...falling(
          5,
          "h-7 w-2.5 rotate-45 bg-linear-to-b from-game-cream to-game-sky shadow-[0_0_8px_var(--color-game-sky)]",
          fromRight,
        ),
        {
          class: `${BASE} h-24 w-24 rounded-lg border-4 border-game-cream bg-game-sky/40 shadow-[0_0_20px_var(--color-game-sky)] animate-quest-bubble`,
          style: { "animation-delay": delay(0.34) },
        },
        ring("h-28 w-28 rounded-full border-4 border-game-sky", 0.4),
        ...spray(14, "h-2.5 w-2.5 rotate-45 bg-game-cream", 0.9, 80),
      ];
    case "hearts":
      return [
        ring(
          "h-28 w-28 rounded-full bg-radial from-game-green/70 to-transparent",
          0.1,
        ),
        ring("h-20 w-20 rounded-full border-4 border-game-green", 0.3),
        ...rising(8, ["text-2xl"], 50).map((p, i) => ({
          ...p,
          text: i % 2 === 0 ? "💚" : "✨",
        })),
      ];
    case "dome":
      return [
        {
          class: `${BASE} h-28 w-28 rounded-full border-4 border-game-blue bg-game-blue/25 shadow-[0_0_24px_var(--color-game-blue)] animate-quest-bubble`,
          style: { "animation-delay": delay(0.15) },
        },
        ...rising(8, ["h-2 w-2 rotate-45 bg-game-blue"], 50),
      ];
    case "eruption":
      return [
        ring("h-24 w-24 rounded-full bg-game-tan/60 blur-sm", 0.3),
        ...erupting(
          10,
          "h-5 w-5 rounded-sm border-2 border-game-brown-dark bg-game-brown",
          0.3,
        ),
        ...erupting(6, "h-3 w-3 rounded-sm bg-game-orange", 0.35),
      ];
    case "fire":
      return [
        ...falling(5, FIREBALL, fromRight),
        ring("h-16 w-16 rounded-full border-4 border-game-orange", 0.36),
        ring(
          "h-10 w-10 rounded-full bg-radial from-game-yellow to-transparent",
          0.36,
        ),
        ...spray(10, EMBER, 0.38, 60),
        ...spray(6, EMBER_RED, 0.42, 40),
      ];
    case "bigslash":
      return [
        ...slashes(2, GOLD_SLASH, [-35, 35]),
        ring("h-16 w-16 rounded-full border-4 border-game-yellow", 0.34),
        ...spray(8, "h-2 w-2 rotate-45 bg-game-yellow", 0.36, 60),
      ];
    case "slash":
      return [
        ...slashes(1, SLASH, [-35]),
        ring("h-12 w-12 rounded-full border-4 border-game-cream", 0.34),
        ...spray(5, "h-1.5 w-1.5 rounded-full bg-game-cream", 0.36, 40),
      ];
    case "claw":
      return [
        ...slashes(3, CLAW, [-50], 12),
        ...spray(5, "h-1.5 w-1.5 rounded-full bg-game-red", 0.38, 40),
      ];
    case "heal":
      return [
        ring(
          "h-20 w-20 rounded-full bg-radial from-game-green/70 to-transparent",
          0.3,
        ),
        ...rising(12, [
          "h-2.5 w-2.5 rotate-45 bg-game-green",
          "h-2 w-2 rounded-full bg-game-mint",
          "h-2 w-2 rotate-45 bg-game-cream",
        ]),
      ];
    case "shield":
      return [
        {
          class: `${BASE} h-24 w-24 rounded-full border-2 border-game-blue bg-game-blue/20 shadow-[0_0_18px_var(--color-game-blue)] animate-quest-bubble`,
          style: { "animation-delay": delay(0.2) },
        },
        ...rising(5, ["h-1.5 w-1.5 rounded-full bg-game-blue"], 40),
      ];
    case "water":
      return [
        ...falling(3, "h-5 w-3.5 rounded-full bg-game-blue", fromRight),
        ring("h-14 w-14 rounded-full border-4 border-game-blue", 0.36),
        ...spray(10, "h-2.5 w-2 rounded-full bg-game-sky", 0.38, 55),
      ];
    case "spore":
      return [
        ...spray(6, "h-9 w-9 rounded-full bg-game-purple/60 blur-sm", 0.2, 35),
        ...rising(8, [
          "h-2 w-2 rounded-full bg-game-green",
          "h-2 w-2 rounded-full bg-game-purple",
        ]),
      ];
    case "ice":
      return [
        ...falling(
          4,
          "h-6 w-2.5 rotate-45 bg-linear-to-b from-game-cream to-game-sky shadow-[0_0_8px_var(--color-game-sky)]",
          fromRight,
        ),
        ring("h-16 w-16 rounded-full border-4 border-game-sky", 0.36),
        ...spray(10, "h-2 w-2 rotate-45 bg-game-cream", 0.38, 55),
      ];
    case "poison":
      return [
        ...slashes(2, CLAW, [-40, -20], 10),
        ring(
          "h-16 w-16 rounded-full bg-radial from-game-green/70 to-transparent",
          0.34,
        ),
        ...rising(8, [
          "h-3 w-3 rounded-full border-2 border-game-green bg-game-green/40",
          "h-2 w-2 rounded-full bg-game-purple",
        ]),
      ];
    case "spooky":
      return [
        ...spray(6, "h-8 w-8 rounded-full bg-game-purple/50 blur-sm", 0.15, 30),
        ring("h-16 w-16 rounded-full border-4 border-game-purple", 0.34),
        ...rising(6, ["h-2 w-2 rounded-full bg-game-cream"]),
      ];
    case "laser":
      return [
        ...slashes(
          1,
          "h-2.5 w-56 rounded-full bg-linear-to-r from-transparent via-game-red to-game-yellow shadow-[0_0_16px_var(--color-game-red)]",
          [0],
        ),
        ring("h-14 w-14 rounded-full border-4 border-game-yellow", 0.34),
        ...spray(8, "h-2 w-2 rounded-full bg-game-yellow", 0.36, 50),
      ];
    case "vine":
      return [
        ...slashes(
          3,
          "h-2 w-28 rounded-full bg-linear-to-r from-transparent via-game-green to-transparent shadow-[0_0_8px_var(--color-game-green)]",
          [-30, 10, -60],
        ),
        ...spray(6, "h-2.5 w-1.5 rounded-full bg-game-green", 0.38, 45),
      ];
    case "thunder":
      return [
        ...falling(
          3,
          "h-10 w-2 bg-linear-to-b from-game-cream to-game-yellow shadow-[0_0_16px_var(--color-game-yellow)]",
          fromRight,
        ),
        ring("h-20 w-20 rounded-full border-4 border-game-yellow", 0.34),
        ring(
          "h-14 w-14 rounded-full bg-radial from-game-cream to-transparent",
          0.34,
        ),
        ...spray(10, "h-2 w-2 rotate-45 bg-game-yellow", 0.36, 65),
      ];
    case "holy":
      return [
        ring(
          "h-24 w-24 rounded-full bg-radial from-game-gold/70 to-transparent",
          0.2,
        ),
        ring("h-16 w-16 rounded-full border-4 border-game-gold", 0.34),
        ...rising(10, [
          "h-2.5 w-2.5 rotate-45 bg-game-gold",
          "h-2 w-2 rounded-full bg-game-cream",
        ]),
      ];
    case "charge":
      return [
        ring("h-20 w-20 rounded-full border-4 border-game-yellow", 0),
        ring("h-20 w-20 rounded-full border-4 border-game-yellow", 0.25),
        ...rising(8, ["h-2 w-2 rotate-45 bg-game-yellow"], 45),
      ];
    case "rock":
      return [
        ...falling(
          4,
          "h-6 w-6 rounded-sm border-2 border-game-brown-dark bg-game-brown",
          fromRight,
          true,
        ),
        ring("h-16 w-16 rounded-full bg-game-tan/50 blur-sm", 0.38),
        ...spray(8, "h-2.5 w-2.5 rounded-sm bg-game-tan", 0.4, 55),
      ];
  }
}
