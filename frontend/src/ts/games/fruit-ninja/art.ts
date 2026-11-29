import { PALETTE as P, PaletteName, mixHex } from "../shared/game-palette";
import { FRUIT_BOOK } from "./fruit-rules";

type Def = { svg: string; width: number; height: number };

const svg = (body: string): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${body}</svg>`;

/** Cute face shared by every fruit. */
const face = (cx: number, cy: number): string => `
  <circle cx="${cx - 7}" cy="${cy}" r="3" fill="${P.ink}"/>
  <circle cx="${cx + 7}" cy="${cy}" r="3" fill="${P.ink}"/>
  <circle cx="${cx - 6}" cy="${cy - 1}" r="1" fill="#fff"/>
  <circle cx="${cx + 8}" cy="${cy - 1}" r="1" fill="#fff"/>
  <path d="M${cx - 4} ${cy + 5} Q${cx} ${cy + 9} ${cx + 4} ${cy + 5}" stroke="${P.ink}" stroke-width="2" fill="none" stroke-linecap="round"/>
  <ellipse cx="${cx - 12}" cy="${cy + 5}" rx="3.5" ry="2" fill="${P.blush}" opacity="0.9"/>
  <ellipse cx="${cx + 12}" cy="${cy + 5}" rx="3.5" ry="2" fill="${P.blush}" opacity="0.9"/>
`;

const shine = (x: number, y: number): string =>
  `<ellipse cx="${x}" cy="${y}" rx="6" ry="4" fill="#fff" opacity="0.45" transform="rotate(-30 ${x} ${y})"/>`;

const banana = svg(`
  <path d="M10 18 Q12 52 48 54 Q58 54 58 48 Q30 46 20 16 Z" fill="${P.yellow}" stroke="${mixHex(P.yellow, "#000000", 0.25)}" stroke-width="2"/>
  <path d="M9 12 L13 19 L19 16 Z" fill="${P.brown}"/>
  <path d="M56 47 L61 50 L57 52 Z" fill="${P.brownDark}"/>
  ${face(34, 40)}
`);

const apple = svg(`
  <path d="M32 18 Q20 8 10 22 Q2 40 16 54 Q24 62 32 56 Q40 62 48 54 Q62 40 54 22 Q44 8 32 18 Z" fill="${P.red}"/>
  <path d="M32 18 Q32 10 36 5" stroke="${P.brownDark}" stroke-width="3" fill="none" stroke-linecap="round"/>
  <path d="M35 10 Q46 2 50 10 Q42 16 35 10 Z" fill="${P.green}"/>
  ${shine(20, 26)}
  ${face(32, 36)}
`);

const watermelon = svg(`
  <circle cx="32" cy="34" r="27" fill="${P.green}"/>
  <g stroke="${mixHex(P.green, "#000000", 0.3)}" stroke-width="4" fill="none" stroke-linecap="round">
    <path d="M20 10 Q14 34 20 58"/><path d="M32 7 Q28 34 32 61"/><path d="M44 10 Q50 34 44 58"/>
  </g>
  ${shine(20, 22)}
  ${face(32, 36)}
`);

const orange = svg(`
  <circle cx="32" cy="35" r="25" fill="${P.orange}"/>
  <g fill="${mixHex(P.orange, "#000000", 0.12)}">
    <circle cx="18" cy="40" r="1.4"/><circle cx="46" cy="44" r="1.4"/><circle cx="40" cy="22" r="1.4"/><circle cx="24" cy="52" r="1.4"/>
  </g>
  <path d="M32 11 Q40 2 48 8 Q40 14 32 11 Z" fill="${P.green}"/>
  ${shine(21, 24)}
  ${face(32, 37)}
`);

const grape = svg(`
  <path d="M32 6 Q33 12 32 14" stroke="${P.brownDark}" stroke-width="3" fill="none" stroke-linecap="round"/>
  <path d="M33 8 Q44 2 48 10 Q40 14 33 8 Z" fill="${P.green}"/>
  <g fill="${P.purple}" stroke="${mixHex(P.purple, "#000000", 0.2)}" stroke-width="1.5">
    <circle cx="20" cy="22" r="9"/><circle cx="32" cy="20" r="9"/><circle cx="44" cy="22" r="9"/>
    <circle cx="26" cy="34" r="9"/><circle cx="38" cy="34" r="9"/>
    <circle cx="20" cy="44" r="8"/><circle cx="44" cy="44" r="8"/>
    <circle cx="32" cy="47" r="9"/><circle cx="32" cy="57" r="6"/>
  </g>
  ${face(32, 36)}
`);

const bomb = svg(`
  <path d="M40 16 Q48 6 54 10" stroke="${P.tan}" stroke-width="3" fill="none" stroke-linecap="round"/>
  <path d="M55 4 l2 4 4 1 -4 2 -1 4 -2 -4 -4 -1 4 -2 Z" fill="${P.yellow}"/>
  <rect x="34" y="12" width="12" height="9" rx="2" fill="${P.grey}" transform="rotate(30 40 16)"/>
  <circle cx="30" cy="38" r="22" fill="${P.ink}"/>
  ${shine(21, 28)}
  <path d="M20 36 L28 40 M40 36 L32 40" stroke="${P.red}" stroke-width="3" stroke-linecap="round"/>
  <path d="M24 48 Q30 44 36 48" stroke="${P.red}" stroke-width="3" fill="none" stroke-linecap="round"/>
`);

const cherry = svg(`
  <path d="M22 36 Q26 16 40 6 Q42 20 44 34" stroke="${P.green}" stroke-width="3" fill="none" stroke-linecap="round"/>
  <path d="M40 6 Q52 2 56 10 Q46 14 40 6 Z" fill="${P.green}"/>
  <circle cx="44" cy="44" r="13" fill="${mixHex(P.red, "#000000", 0.18)}"/>
  <circle cx="22" cy="44" r="15" fill="${P.red}"/>
  ${shine(16, 38)}
  ${face(22, 45)}
`);

const peach = svg(`
  <path d="M32 14 Q8 12 8 38 Q10 60 32 60 Q54 60 56 38 Q56 12 32 14 Z" fill="${P.sunset}"/>
  <path d="M32 16 Q26 34 32 58" stroke="${mixHex(P.sunset, P.red, 0.4)}" stroke-width="2.5" fill="none" stroke-linecap="round"/>
  <ellipse cx="44" cy="40" rx="10" ry="14" fill="${P.pink}" opacity="0.35"/>
  <path d="M32 14 Q36 4 46 6 Q42 14 32 14 Z" fill="${P.green}"/>
  ${shine(20, 26)}
  ${face(30, 38)}
`);

const kiwi = svg(`
  <ellipse cx="32" cy="35" rx="26" ry="24" fill="${P.brown}"/>
  <ellipse cx="32" cy="35" rx="21" ry="19" fill="${P.frog}"/>
  <ellipse cx="32" cy="35" rx="8" ry="7" fill="${P.mint}"/>
  <g fill="${P.ink}">
    <circle cx="20" cy="28" r="1.5"/><circle cx="44" cy="28" r="1.5"/><circle cx="18" cy="40" r="1.5"/>
    <circle cx="46" cy="40" r="1.5"/><circle cx="26" cy="49" r="1.5"/><circle cx="38" cy="49" r="1.5"/>
    <circle cx="26" cy="21" r="1.5"/><circle cx="38" cy="21" r="1.5"/>
  </g>
  ${face(32, 36)}
`);

const pineapple = svg(`
  <path d="M32 22 L22 4 L30 14 L32 2 L34 14 L42 4 Z" fill="${P.green}"/>
  <ellipse cx="32" cy="42" rx="20" ry="20" fill="${P.gold}"/>
  <g stroke="${mixHex(P.gold, P.brown, 0.6)}" stroke-width="2" fill="none">
    <path d="M16 32 L36 60"/><path d="M24 24 L48 56"/><path d="M48 32 L28 60"/><path d="M40 24 L16 56"/>
  </g>
  ${shine(22, 32)}
  ${face(32, 42)}
`);

const coconut = svg(`
  <circle cx="32" cy="35" r="25" fill="${P.brownDark}"/>
  <g stroke="${mixHex(P.brownDark, "#000000", 0.3)}" stroke-width="2" stroke-linecap="round">
    <path d="M14 26 l4 2"/><path d="M48 22 l4 3"/><path d="M12 44 l4 1"/><path d="M50 46 l3 -2"/><path d="M30 12 l3 1"/>
  </g>
  <g fill="${P.tan}"><circle cx="26" cy="18" r="2.2"/><circle cx="32" cy="16" r="2.2"/><circle cx="38" cy="18" r="2.2"/></g>
  ${shine(20, 26)}
  ${face(32, 38)}
`);

const dragonfruit = svg(`
  <path d="M32 6 Q10 14 10 36 Q12 60 32 60 Q52 60 54 36 Q54 14 32 6 Z" fill="${P.pink}"/>
  <g fill="${P.green}">
    <path d="M32 6 L26 0 L36 2 Z"/><path d="M14 22 L4 18 L12 30 Z"/><path d="M50 22 L60 18 L52 30 Z"/>
    <path d="M10 44 L2 46 L12 52 Z"/><path d="M54 44 L62 46 L52 52 Z"/><path d="M24 58 L20 64 L30 60 Z"/><path d="M40 58 L44 64 L34 60 Z"/>
  </g>
  ${shine(20, 24)}
  ${face(32, 38)}
`);

const golden = svg(`
  <circle cx="32" cy="36" r="30" fill="${P.yellow}" opacity="0.35"/>
  <path d="M32 18 Q20 8 10 22 Q2 40 16 54 Q24 62 32 56 Q40 62 48 54 Q62 40 54 22 Q44 8 32 18 Z" fill="${P.gold}" stroke="${mixHex(P.gold, P.brown, 0.5)}" stroke-width="2"/>
  <path d="M32 18 Q32 10 36 5" stroke="${P.brownDark}" stroke-width="3" fill="none" stroke-linecap="round"/>
  <path d="M35 10 Q46 2 50 10 Q42 16 35 10 Z" fill="${P.green}"/>
  <path d="M8 10 l2 4 4 1 -4 2 -1 4 -2 -4 -4 -1 4 -2 Z" fill="#fff"/>
  <path d="M54 50 l1.5 3 3 1 -3 1.5 -1 3 -1.5 -3 -3 -1 3 -1.5 Z" fill="#fff"/>
  ${shine(20, 26)}
  ${face(32, 36)}
`);

/** Fruit kinds in typeIdx order = fruit book order (see fruit-rules). */
export const FRUIT_KINDS: readonly string[] = FRUIT_BOOK.map((k) => k.key);

/** Juice colour per fruit kind, for splats and particles. */
export const JUICE: PaletteName[] = [
  "yellow",
  "red",
  "pink",
  "orange",
  "purple",
  "red",
  "sunset",
  "frog",
  "gold",
  "cream",
  "pink",
  "gold",
];

const SVGS: Record<string, string> = {
  banana,
  apple,
  watermelon,
  orange,
  grape,
  cherry,
  peach,
  kiwi,
  pineapple,
  coconut,
  dragonfruit,
  golden,
};

/** A fruit's SVG as a data URL (for the DOM fruit book). */
export const fruitImageUrl = (key: string): string =>
  `data:image/svg+xml;utf8,${encodeURIComponent(SVGS[key] ?? apple)}`;

export function fruitTextureDefs(): Record<string, Def> {
  const defs: Record<string, Def> = {
    "fn-bomb": { svg: bomb, width: 64, height: 64 },
  };
  for (const k of FRUIT_KINDS) {
    defs[`fn-${k}`] = { svg: SVGS[k] ?? apple, width: 64, height: 64 };
  }
  return defs;
}
