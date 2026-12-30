/**
 * Original flat drawings for the barbershop design: stand-ins until the shop's own photographs arrive.
 * hero is a chair on a transparent ground, the others are scenes.
 */
const INK = "#171412";
const LEATHER = "#7b2d26";
const BRASS = "#c9974f";
const STEEL = "#b9b4ad";

const svg = (w: number, h: number, body: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`;

const chair = `<ellipse cx="450" cy="1010" rx="260" ry="26" fill="#000" opacity=".16"/>
<ellipse cx="450" cy="985" rx="190" ry="30" fill="${STEEL}"/><rect x="422" y="800" width="56" height="180" fill="${STEEL}"/><rect x="436" y="800" width="12" height="180" fill="#fff" opacity=".5"/>
<path d="M560 850 L700 930 L690 955 L545 885 Z" fill="${STEEL}"/><rect x="600" y="925" width="150" height="26" rx="10" fill="${INK}"/>
<path d="M300 90 Q450 40 600 90 L590 210 Q450 180 310 210 Z" fill="${LEATHER}"/><rect x="425" y="200" width="50" height="60" fill="${STEEL}"/>
<path d="M255 270 Q450 215 645 270 L625 660 Q450 700 275 660 Z" fill="${LEATHER}"/>
<g stroke="#5b1d18" stroke-width="7" fill="none"><path d="M350 260 L362 668"/><path d="M450 245 V682"/><path d="M550 260 L538 668"/></g>
<path d="M225 680 Q450 730 675 680 L700 790 Q450 850 200 790 Z" fill="#8c362e"/>
<path d="M170 520 H265 V570 H215 V740 H170 Z M730 520 H635 V570 H685 V740 H730 Z" fill="${STEEL}"/><rect x="155" y="490" width="125" height="42" rx="20" fill="${INK}"/><rect x="620" y="490" width="125" height="42" rx="20" fill="${INK}"/>
<g fill="${BRASS}"><circle cx="350" cy="140" r="9"/><circle cx="450" cy="126" r="9"/><circle cx="550" cy="140" r="9"/></g>`;

const pole = (x: number, y: number, h: number) => {
  const bands = Array.from({ length: Math.ceil(h / 60) + 1 }, (_, i) => `<path d="M${x} ${y + i * 60} l60 -40 v24 l-60 40 Z" fill="${i % 2 ? BRASS : LEATHER}"/>`).join("");
  return `<clipPath id="p${x}"><rect x="${x}" y="${y}" width="60" height="${h}"/></clipPath><rect x="${x}" y="${y}" width="60" height="${h}" fill="#f5efe6"/><g clip-path="url(#p${x})">${bands}</g><rect x="${x - 8}" y="${y - 26}" width="76" height="28" rx="10" fill="${STEEL}"/><rect x="${x - 8}" y="${y + h}" width="76" height="28" rx="10" fill="${STEEL}"/>`;
};

const room = svg(
  1600,
  1100,
  `<rect width="1600" height="1100" fill="#2a1d16"/><g fill="#35251c">${[0, 1, 2, 3, 4].map((i) => `<rect x="${30 + i * 315}" y="60" width="285" height="700"/>`).join("")}</g><rect y="800" width="1600" height="300" fill="#8a7a68"/><rect y="800" width="1600" height="16" fill="${INK}"/>
${[330, 1010].map((x) => `<rect x="${x}" y="130" width="260" height="430" rx="130" fill="${BRASS}"/><rect x="${x + 14}" y="144" width="232" height="402" rx="116" fill="#b8c2c4"/><path d="M${x + 50} 480 L${x + 190} 230" stroke="#fff" stroke-width="16" opacity=".35"/>`).join("")}
<g fill="#ffd9a0">${[255, 690, 910, 1345].map((x) => `<circle cx="${x}" cy="300" r="120" opacity=".12"/><rect x="${x - 17}" y="240" width="34" height="120" rx="17"/>`).join("")}</g>
<rect x="250" y="640" width="1100" height="36" fill="#d9d2c8"/><rect x="270" y="676" width="1060" height="124" fill="#1d1410"/>
<g transform="translate(470 330) scale(.72)">${chair}</g>${pole(1480, 260, 330)}`,
);

const scissors = svg(
  1000,
  1000,
  `<rect width="1000" height="1000" fill="#ece6dc"/><g transform="rotate(-24 500 500)" fill="none" stroke="${INK}" stroke-width="34"><circle cx="395" cy="790" r="85"/><circle cx="605" cy="790" r="85"/></g><g transform="rotate(-24 500 500)"><path d="M430 712 L560 150 L590 170 L480 725 Z" fill="${STEEL}"/><path d="M570 712 L440 150 L410 170 L520 725 Z" fill="#8f8a83"/><circle cx="500" cy="560" r="18" fill="${BRASS}"/></g>`,
);
const comb = svg(
  1000,
  750,
  `<rect width="1000" height="750" fill="${INK}"/><rect x="140" y="250" width="720" height="90" rx="18" fill="${BRASS}"/><g fill="${BRASS}">${Array.from({ length: 34 }, (_, i) => `<rect x="${150 + i * 21}" y="330" width="${i < 17 ? 12 : 7}" height="170" rx="4"/>`).join("")}</g>`,
);
const front = svg(1000, 1250, `<rect width="1000" height="1250" fill="${LEATHER}"/><rect x="180" y="190" width="640" height="1060" fill="#211712"/><rect x="230" y="240" width="540" height="620" fill="#d8c7a8"/><path d="M330 860 V560 q170 -230 340 0 V860 Z" fill="#2a1d16" opacity=".85"/>${pole(840, 380, 420)}`);

const portrait = (skin: string, hair: string, wall: string) =>
  svg(
    900,
    1125,
    `<rect width="900" height="1125" fill="${wall}"/><path d="M130 1125 Q150 790 380 750 H520 Q750 790 770 1125 Z" fill="${INK}"/><path d="M300 1125 V880 H600 V1125 Z" fill="${LEATHER}"/><path d="M330 880 L385 750 M570 880 L515 750" stroke="${LEATHER}" stroke-width="26"/><rect x="385" y="620" width="130" height="150" fill="${skin}"/><ellipse cx="450" cy="480" rx="165" ry="205" fill="${skin}"/><path d="M280 470 Q270 230 450 225 Q640 230 620 470 Q600 340 450 335 Q310 335 280 470 Z" fill="${hair}"/><path d="M290 520 Q300 700 450 705 Q600 700 610 520 Q570 610 450 600 Q330 610 290 520 Z" fill="${hair}"/>`,
  );

/** The same man before and after: loose shirt and wild hair, or jacket and a neat cut. */
const person = (tidy: boolean) => {
  const skin = "#b98062";
  const hair = "#2a1a12";
  const wild = Array.from({ length: 15 }, (_, i) => `<circle cx="${450 + Math.cos((i / 14) * Math.PI) * 185}" cy="${330 - Math.sin((i / 14) * Math.PI) * 165}" r="${58 + (i % 3) * 12}"/>`).join("");
  const beard = tidy ? '<path d="M318 400 Q320 560 450 572 Q580 560 582 400 Q560 480 450 470 Q340 480 318 400 Z"/>' : '<path d="M300 370 Q270 640 380 690 Q450 730 520 690 Q630 640 600 370 Q560 470 450 455 Q340 470 300 370 Z"/>';
  const top = tidy ? '<path d="M296 420 Q278 130 470 135 Q628 130 604 420 L584 420 Q590 270 540 225 Q430 260 330 235 Q310 280 316 420 Z"/>' : `<g>${wild}</g>`;
  const clothes = tidy
    ? `<path d="M120 1400 Q110 720 360 660 H540 Q790 720 780 1400 Z" fill="#23262d"/><path d="M365 660 L450 900 L535 660 Z" fill="#f4f1ec"/><path d="M360 660 L330 760 L450 960 L570 760 L540 660 L450 900 Z" fill="#32363f"/>`
    : `<path d="M110 1400 Q90 740 350 670 H550 Q810 740 790 1400 Z" fill="#6d6a48"/><path d="M350 670 L400 1400 H500 L550 670 Z" fill="#d9d2c3"/><path d="M200 900 l70 30 M640 980 l80 -20" stroke="#55523a" stroke-width="10"/>`;
  return svg(900, 1400, `${clothes}${tidy ? "" : `<g fill="${hair}">${top}</g>`}<rect x="385" y="540" width="130" height="150" fill="${skin}"/><ellipse cx="450" cy="380" rx="150" ry="190" fill="${skin}"/><g fill="${hair}">${tidy ? top : ""}${beard}</g><g fill="${hair}"><circle cx="395" cy="365" r="11"/><circle cx="505" cy="365" r="11"/></g><path d="M405 510 Q450 ${tidy ? 545 : 500} 495 510" fill="none" stroke="#f0d5c3" stroke-width="10"/>`);
};

const cutting = svg(
  1600,
  1100,
  `<rect width="1600" height="1100" fill="#1f1511"/><circle cx="1080" cy="420" r="430" fill="#c9974f" opacity=".16"/><ellipse cx="1080" cy="560" rx="230" ry="290" fill="#b98062"/><path d="M850 560 Q820 210 1080 215 Q1340 210 1310 560 Q1290 380 1200 350 Q1060 400 930 360 Q865 420 850 560 Z" fill="#2a1a12"/><path d="M740 1100 Q760 860 1080 840 Q1400 860 1420 1100 Z" fill="#f4f1ec"/><g transform="translate(1010 -60) rotate(38 250 300) scale(.62)"><path d="M430 712 L560 150 L590 170 L480 725 Z" fill="#e2ded7"/><path d="M570 712 L440 150 L410 170 L520 725 Z" fill="#b9b4ad"/></g><rect x="1290" y="330" width="250" height="36" rx="10" transform="rotate(-24 1290 330)" fill="#c9974f"/>`,
);

export function barberArt(templateId: string): [string, string][] {
  if (!templateId.startsWith("barber-")) return [];
  const story = templateId === "barber-story";
  return [
    ["hero.svg", svg(900, 1050, chair)],
    ["about.svg", room],
    ["work-1.svg", story ? person(false) : room],
    ["work-2.svg", story ? room : scissors],
    ["work-3.svg", story ? cutting : comb],
    ["work-4.svg", story ? person(true) : front],
    ["team-1.svg", portrait("#b98062", "#241712", "#cbb99c")],
    ["team-2.svg", portrait("#8d5a40", "#0f0c0b", "#a9a196")],
    ["team-3.svg", portrait("#d2a283", "#5a3420", "#b98f6a")],
  ];
}
