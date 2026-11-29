import { PALETTE as P, mixHex } from "../shared/game-palette";
import { MONSTER_KINDS, type MonsterKind } from "./wave-appearance";

/** Monster body colour per floor (Moss, Crystal, Ember, Moonlit). */
const FLOOR_TINTS: Record<MonsterKind, string[]> = {
  slime: [P.green, P.sky, P.orange, P.purple],
  imp: [P.tan, P.mint, P.yellow, P.blush],
  guardian: [P.pink, P.blue, P.red, P.navy],
  bat: [P.purple, P.navy, P.brownDark, P.dusk],
  golem: [P.grey, P.blue, P.brown, P.navy],
  mimic: [P.brown, P.brown, P.brown, P.brownDark],
  ghost: [P.mint, P.sky, P.tan, P.cream],
};

const face = (cx: number, cy: number, cross = false): string => `
  <ellipse cx="${cx - 9}" cy="${cy}" rx="4.5" ry="6" fill="${P.ink}"/>
  <ellipse cx="${cx + 9}" cy="${cy}" rx="4.5" ry="6" fill="${P.ink}"/>
  <circle cx="${cx - 8}" cy="${cy - 2}" r="1.6" fill="#fff"/>
  <circle cx="${cx + 10}" cy="${cy - 2}" r="1.6" fill="#fff"/>
  ${cross ? `<path d="M${cx - 15} ${cy - 10} L${cx - 4} ${cy - 7} M${cx + 15} ${cy - 10} L${cx + 4} ${cy - 7}" stroke="${P.ink}" stroke-width="3" stroke-linecap="round"/>` : ""}
  <ellipse cx="${cx - 15}" cy="${cy + 8}" rx="4" ry="2.5" fill="${P.blush}"/>
  <ellipse cx="${cx + 15}" cy="${cy + 8}" rx="4" ry="2.5" fill="${P.blush}"/>
  <path d="M${cx - 5} ${cy + 10} Q${cx} ${cy + 14} ${cx + 5} ${cy + 10}" stroke="${P.ink}" stroke-width="2.4" fill="none" stroke-linecap="round"/>`;

function slime(color: string): string {
  const dark = mixHex(color, "#000000", 0.25);
  return `
    <ellipse cx="40" cy="70" rx="30" ry="6" fill="${P.ink}" opacity="0.2"/>
    <path d="M8 66 Q6 30 40 16 Q74 30 72 66 Q56 72 40 68 Q24 72 8 66 Z" fill="${color}"/>
    <path d="M60 30 Q72 44 72 66 Q64 68 58 66 Q66 48 60 30 Z" fill="${dark}" opacity="0.35"/>
    <ellipse cx="26" cy="32" rx="7" ry="10" fill="#fff" opacity="0.5" transform="rotate(-25 26 32)"/>
    ${face(40, 46)}`;
}

function imp(color: string): string {
  const dark = mixHex(color, "#000000", 0.3);
  return `
    <ellipse cx="40" cy="72" rx="24" ry="5" fill="${P.ink}" opacity="0.2"/>
    <path d="M10 40 Q2 24 14 18 Q14 34 22 40 Z" fill="${dark}"/>
    <path d="M70 40 Q78 24 66 18 Q66 34 58 40 Z" fill="${dark}"/>
    <path d="M24 22 L18 4 L34 16 Z" fill="${P.orange}"/>
    <path d="M56 22 L62 4 L46 16 Z" fill="${P.orange}"/>
    <circle cx="40" cy="42" r="26" fill="${color}"/>
    <path d="M28 66 L26 74 M52 66 L54 74" stroke="${dark}" stroke-width="5" stroke-linecap="round"/>
    ${face(40, 40)}`;
}

function guardian(color: string): string {
  const dark = mixHex(color, "#000000", 0.3);
  const light = mixHex(color, "#ffffff", 0.35);
  return `
    <ellipse cx="40" cy="74" rx="30" ry="5" fill="${P.ink}" opacity="0.2"/>
    <rect x="6" y="34" width="14" height="26" rx="7" fill="${dark}"/>
    <rect x="60" y="34" width="14" height="26" rx="7" fill="${dark}"/>
    <path d="M40 6 L68 18 L66 52 Q60 70 40 74 Q20 70 14 52 L12 18 Z" fill="${color}"/>
    <path d="M40 6 L68 18 L66 26 L14 26 L12 18 Z" fill="${light}"/>
    <circle cx="40" cy="16" r="4" fill="${P.gold}"/>
    ${face(40, 44, true)}`;
}

function bat(color: string): string {
  const dark = mixHex(color, "#000000", 0.3);
  return `
    <ellipse cx="40" cy="74" rx="18" ry="4" fill="${P.ink}" opacity="0.2"/>
    <path d="M30 38 Q14 18 2 30 Q8 34 6 42 Q14 38 16 46 Q22 40 30 46 Z" fill="${dark}"/>
    <path d="M50 38 Q66 18 78 30 Q72 34 74 42 Q66 38 64 46 Q58 40 50 46 Z" fill="${dark}"/>
    <path d="M28 24 L26 10 L36 20 Z M52 24 L54 10 L44 20 Z" fill="${color}"/>
    <circle cx="40" cy="40" r="17" fill="${color}"/>
    <path d="M35 52 L37 57 L39 52 M41 52 L43 57 L45 52" fill="#fff"/>
    ${face(40, 38)}`;
}

function golem(color: string): string {
  const dark = mixHex(color, "#000000", 0.3);
  const light = mixHex(color, "#ffffff", 0.3);
  return `
    <ellipse cx="40" cy="75" rx="32" ry="4" fill="${P.ink}" opacity="0.2"/>
    <rect x="2" y="30" width="18" height="30" rx="8" fill="${dark}"/>
    <rect x="60" y="30" width="18" height="30" rx="8" fill="${dark}"/>
    <rect x="14" y="10" width="52" height="58" rx="12" fill="${color}"/>
    <path d="M22 20 L30 26 L26 34 M54 56 L48 50 L56 44" stroke="${light}" stroke-width="3" fill="none" stroke-linecap="round"/>
    <rect x="22" y="66" width="12" height="9" rx="3" fill="${dark}"/>
    <rect x="46" y="66" width="12" height="9" rx="3" fill="${dark}"/>
    ${face(40, 40, true)}`;
}

/** A treasure chest - how a mimic looks on the map. */
function chest(color: string): string {
  const dark = mixHex(color, "#000000", 0.3);
  return `
    <ellipse cx="40" cy="72" rx="28" ry="5" fill="${P.ink}" opacity="0.2"/>
    <rect x="12" y="38" width="56" height="32" rx="5" fill="${color}"/>
    <path d="M12 40 Q12 20 40 20 Q68 20 68 40 Z" fill="${dark}"/>
    <rect x="12" y="36" width="56" height="6" fill="${P.gold}"/>
    <rect x="35" y="34" width="10" height="14" rx="2" fill="${P.gold}"/>
    <circle cx="40" cy="42" r="2" fill="${P.ink}"/>`;
}

function mimic(color: string): string {
  const dark = mixHex(color, "#000000", 0.3);
  return `
    <ellipse cx="40" cy="74" rx="28" ry="5" fill="${P.ink}" opacity="0.2"/>
    <rect x="12" y="44" width="56" height="28" rx="5" fill="${color}"/>
    <path d="M10 34 Q10 8 40 8 Q70 8 70 34 Z" fill="${dark}"/>
    <rect x="10" y="32" width="60" height="5" fill="${P.gold}"/>
    <path d="M16 37 L20 45 L24 37 L28 45 L32 37 L36 45 L40 37 L44 45 L48 37 L52 45 L56 37 L60 45 L64 37 Z" fill="#fff"/>
    <path d="M16 44 L20 38 L24 44 L28 38 L32 44 L36 38 L40 44 L44 38 L48 44 L52 38 L56 44 L60 38 L64 44 Z" fill="#fff"/>
    <path d="M30 44 Q40 52 50 44" fill="${P.red}"/>
    <ellipse cx="30" cy="22" rx="5" ry="6" fill="#fff"/>
    <ellipse cx="50" cy="22" rx="5" ry="6" fill="#fff"/>
    <circle cx="31" cy="23" r="2.6" fill="${P.ink}"/>
    <circle cx="49" cy="23" r="2.6" fill="${P.ink}"/>`;
}

function ghost(color: string): string {
  return `
    <ellipse cx="40" cy="76" rx="20" ry="3" fill="${P.ink}" opacity="0.15"/>
    <path d="M14 70 L14 36 Q14 10 40 10 Q66 10 66 36 L66 70 L58 63 L49 70 L40 63 L31 70 L22 63 Z" fill="${color}" opacity="0.92"/>
    <path d="M14 36 Q14 52 20 60 L22 63 L14 70 Z" fill="#fff" opacity="0.35"/>
    ${face(40, 36)}`;
}

/** A gold crown on top of a boss. */
const CROWN = `
  <path d="M24 12 L28 0 L35 8 L40 -2 L45 8 L52 0 L56 12 Z" fill="${P.gold}" stroke="${P.ink}" stroke-width="1.5"/>
  <circle cx="40" cy="6" r="2" fill="${P.red}"/>`;

const DRAW: Record<MonsterKind, (c: string) => string> = {
  slime,
  imp,
  guardian,
  bat,
  golem,
  mimic,
  ghost,
};

/**
 * Full SVG for a monster on a given floor (used by Phaser and the battle
 * card). `boss` adds a crown; `map` shows a mimic as a plain chest.
 */
export function monsterSvg(
  kind: MonsterKind,
  floorIndex: number,
  opts: { boss?: boolean; map?: boolean } = {},
): string {
  const tints = FLOOR_TINTS[kind];
  const color = tints[floorIndex % tints.length] ?? P.green;
  const body =
    kind === "mimic" && opts.map === true ? chest(color) : DRAW[kind](color);
  return opts.boss === true
    ? `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -10 80 90">${body}${CROWN}</svg>`
    : `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80">${body}</svg>`;
}

/** The same SVG as an <img> src. */
export const monsterSrc = (
  kind: MonsterKind,
  floorIndex: number,
  opts: { boss?: boolean; map?: boolean } = {},
): string =>
  `data:image/svg+xml;charset=utf-8,${encodeURIComponent(monsterSvg(kind, floorIndex, opts))}`;

export const monsterKey = (
  kind: MonsterKind,
  floorIndex: number,
  boss = false,
): string => `rpg-${kind}-${floorIndex % 4}${boss ? "-boss" : ""}`;

export function rpgTextureDefs(): Record<
  string,
  { svg: string; width: number; height: number }
> {
  const defs: Record<string, { svg: string; width: number; height: number }> =
    {};
  for (const kind of MONSTER_KINDS) {
    for (let f = 0; f < 4; f++) {
      defs[monsterKey(kind, f)] = {
        svg: monsterSvg(kind, f, { map: true }),
        width: 80,
        height: 80,
      };
      defs[monsterKey(kind, f, true)] = {
        svg: monsterSvg(kind, f, { boss: true }),
        width: 80,
        height: 90,
      };
    }
  }
  return defs;
}
