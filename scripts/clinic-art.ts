/**
 * Original, hand-written SVG illustrations of clinic people and rooms, used only for
 * template previews. Nothing here comes from a photo library or another designer.
 * Customer websites use the clinic's own photographs.
 */

interface Look {
  skin: string;
  shade: string;
  hair: string;
  shirt: string;
  style: "short" | "bun" | "long";
}

const LOOKS: Look[] = [
  { skin: "#c98a63", shade: "#b0724e", hair: "#2a1a14", shirt: "#3d8f8a", style: "bun" },
  { skin: "#a96f4c", shade: "#93593a", hair: "#17100d", shirt: "#47678f", style: "short" },
  { skin: "#dda67f", shade: "#c58a64", hair: "#4a2c1d", shirt: "#a65a52", style: "long" },
];

/** A person in a white coat, drawn on an 800 × 880 field and standing on its lower edge. */
function person({ skin, shade, hair, shirt, style }: Look): string {
  const behind =
    style === "long"
      ? `<path d="M262 300 C 250 130 550 130 538 300 C 548 420 590 500 560 540 L 240 540 C 210 500 252 420 262 300 Z" fill="${hair}"/>`
      : style === "bun"
        ? `<circle cx="400" cy="148" r="66" fill="${hair}"/>`
        : "";
  const front =
    style === "short"
      ? `<path d="M286 300 C 268 168 372 140 440 158 C 520 170 528 232 514 300 C 500 244 478 226 452 214 C 400 250 340 248 300 238 C 292 258 288 276 286 300 Z" fill="${hair}"/>`
      : `<path d="M284 318 C 262 160 368 150 420 160 C 506 172 534 232 516 318 C 506 262 484 232 448 214 C 414 262 346 270 298 266 C 290 282 286 298 284 318 Z" fill="${hair}"/>`;
  return `${behind}
<path d="M120 880 C 124 668 190 560 318 526 L 400 560 L 482 526 C 610 560 676 668 680 880 Z" fill="#fbfcfc" stroke="#d3dcdd" stroke-width="4"/>
<path d="M326 524 L 400 760 L 474 524 L 440 506 L 360 506 Z" fill="${shirt}"/>
<path d="M352 430 h96 v92 q -48 52 -96 0 Z" fill="${shade}"/>
<ellipse cx="400" cy="320" rx="115" ry="142" fill="${skin}"/>
<ellipse cx="286" cy="332" rx="17" ry="27" fill="${skin}"/><ellipse cx="514" cy="332" rx="17" ry="27" fill="${skin}"/>
${front}
<path d="M338 322 q 18 -16 36 0 M426 322 q 18 -16 36 0" fill="none" stroke="#2a1a14" stroke-width="8" stroke-linecap="round"/>
<path d="M355 392 q 45 36 90 0" fill="none" stroke="#7c3328" stroke-width="9" stroke-linecap="round"/>
<path d="M326 524 L 292 590 L 336 614 L 306 652 L 400 780 M474 524 L 508 590 L 464 614 L 494 652 L 400 780 M400 780 V 880" fill="none" stroke="#c3ced0" stroke-width="5" stroke-linejoin="round"/>
<path d="M318 540 C 268 640 270 726 322 746 C 372 764 380 700 378 676 M482 540 C 520 622 526 674 514 708" fill="none" stroke="#33454a" stroke-width="12" stroke-linecap="round"/>
<circle cx="378" cy="662" r="22" fill="#9fb0b4" stroke="#33454a" stroke-width="8"/><circle cx="512" cy="724" r="14" fill="#33454a"/>
<rect x="536" y="690" width="82" height="10" rx="5" fill="#c3ced0"/><rect x="560" y="650" width="12" height="48" rx="6" fill="${shirt}"/>`;
}

const svg = (w: number, h: number, body: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`;

const plant = (x: number, y: number, s: number, leaf: string) => {
  const leaves = [-62, -30, 0, 30, 62].map((turn, i) => `<path d="M0 0 C -46 -60 -34 -150 0 -190 C 34 -150 46 -60 0 0 Z" transform="rotate(${turn}) scale(${i === 2 ? 1.15 : 0.95})" fill="${leaf}" opacity="${i % 2 ? 0.8 : 1}"/>`).join("");
  return `<g transform="translate(${x} ${y}) scale(${s})">${leaves}<path d="M-70 -8 h140 l -20 130 h -100 Z" fill="#c77c55"/><rect x="-78" y="-22" width="156" height="26" rx="8" fill="#b36c47"/></g>`;
};

const chair = (x: number, y: number, s: number, fill: string) =>
  `<g transform="translate(${x} ${y}) scale(${s})"><rect x="-110" y="-230" width="220" height="190" rx="60" fill="${fill}"/><rect x="-140" y="-80" width="280" height="90" rx="40" fill="${fill}"/><rect x="-120" y="-60" width="240" height="40" rx="20" fill="#fff" opacity=".22"/><path d="M-100 8 l -18 92 M100 8 l 18 92" stroke="#6b4a33" stroke-width="18" stroke-linecap="round"/></g>`;

const window_ = (x: number, y: number, w: number, h: number) =>
  `<g transform="translate(${x} ${y})"><rect width="${w}" height="${h}" rx="${w / 2}" fill="#cfe8ee"/><rect y="${h / 2}" width="${w}" height="${h / 2}" fill="#cfe8ee"/><path d="M${w / 2} 0 V ${h} M0 ${h / 2} H ${w}" stroke="#fff" stroke-width="12"/><rect width="${w}" height="${h}" fill="none" stroke="#fff" stroke-width="16"/></g>`;

/** A quiet room: wall, floor, and whatever furniture is placed in it. */
const room = (w: number, h: number, wall: string, floor: string, body: string) => svg(w, h, `<rect width="${w}" height="${h}" fill="${wall}"/><rect y="${h * 0.76}" width="${w}" height="${h * 0.24}" fill="${floor}"/>${body}`);

export const CLINIC_DESIGNS = ["clinic-harbour", "clinic-meadow", "clinic-coral"];

export function clinicArt(templateId: string, colors: { primary: string; accent: string; surface: string }): [string, string][] {
  if (!CLINIC_DESIGNS.includes(templateId)) return [];
  const { primary, accent, surface } = colors;
  const portrait = (look: Look) => svg(800, 880, `<rect width="800" height="880" fill="${surface}"/><circle cx="400" cy="360" r="300" fill="${accent}" opacity=".45"/>${person(look)}`);
  const [first, second, third] = LOOKS as [Look, Look, Look];
  return [
    ["hero.svg", svg(800, 880, person(first))],
    ["about.svg", room(1200, 1300, surface, "#dccdb6", `${window_(150, 160, 380, 560)}${chair(760, 960, 1.35, primary)}${plant(320, 1060, 1.25, "#3f7d53")}<circle cx="840" cy="330" r="96" fill="${accent}"/>`)],
    ["work-1.svg", room(1000, 1250, surface, "#dccdb6", `${window_(300, 150, 400, 560)}${plant(500, 1010, 1.4, "#3f7d53")}`)],
    ["work-2.svg", room(1000, 750, "#eef3f2", "#cdbca2", `${chair(310, 580, 1.15, primary)}${chair(690, 580, 1.15, primary)}${plant(905, 610, 0.75, "#4c8a60")}<rect x="400" y="110" width="200" height="150" rx="16" fill="${accent}"/>`)],
    ["work-3.svg", room(1000, 1250, "#f3ede4", "#c9b496", `<rect x="120" y="720" width="760" height="300" rx="36" fill="${primary}"/><rect x="90" y="690" width="820" height="56" rx="24" fill="#8a6446"/>${plant(250, 660, 0.9, "#3f7d53")}<circle cx="670" cy="360" r="150" fill="${accent}"/>`)],
    ["team-1.svg", portrait(first)],
    ["team-2.svg", portrait(second)],
    ["team-3.svg", portrait(third)],
  ];
}
