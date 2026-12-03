/**
 * Original, hand-written SVG drawings of bakery items, used only for template previews.
 * Nothing here comes from a photo library or another designer. Customer websites use
 * the customer's own photographs.
 */

const n = (v: number) => Math.round(v * 10) / 10;

const DEFS = `<defs>
<radialGradient id="crust" cx=".4" cy=".28" r=".85"><stop offset="0" stop-color="#ffd98a"/><stop offset=".45" stop-color="#e29a3f"/><stop offset="1" stop-color="#8f4a17"/></radialGradient>
<radialGradient id="bread" cx=".4" cy=".25" r=".85"><stop offset="0" stop-color="#eec084"/><stop offset=".5" stop-color="#b8742f"/><stop offset="1" stop-color="#65340f"/></radialGradient>
<radialGradient id="dough" cx=".45" cy=".35" r=".75"><stop offset="0" stop-color="#f6d49c"/><stop offset="1" stop-color="#b9792f"/></radialGradient>
<linearGradient id="cream" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fffdf7"/><stop offset="1" stop-color="#ecd9bd"/></linearGradient>
<linearGradient id="sponge" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fbeed8"/><stop offset=".55" stop-color="#fffaf0"/><stop offset="1" stop-color="#dcc4a0"/></linearGradient>
<linearGradient id="paper" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#b5603a"/><stop offset=".5" stop-color="#d98a5c"/><stop offset="1" stop-color="#8f4424"/></linearGradient>
<radialGradient id="berry" cx=".35" cy=".3" r=".75"><stop offset="0" stop-color="#ff8a86"/><stop offset=".5" stop-color="#c92f3c"/><stop offset="1" stop-color="#6f0f1d"/></radialGradient>
<linearGradient id="wood" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b9834f"/><stop offset="1" stop-color="#6f4524"/></linearGradient>
<filter id="blur" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="22"/></filter>
</defs>`;

const shadow = (x: number, y: number, rx: number, ry: number, opacity = 0.34) =>
  `<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(rx)}" ry="${n(ry)}" fill="#2a1204" opacity="${opacity}" filter="url(#blur)"/>`;

const place = (x: number, y: number, scale: number, body: string, turn = 0) => `<g transform="translate(${n(x)} ${n(y)}) rotate(${turn}) scale(${n(scale * 100) / 100})">${body}</g>`;

/** Drawings are centred on 0,0 and roughly 400 units wide. */
function croissant(): string {
  const left = [
    "M-218 96 C -206 52 -178 14 -142 -8 L -98 62 C -138 58 -182 70 -218 96 Z",
    "M-162 -8 C -132 -58 -92 -86 -46 -96 L -38 84 C -62 66 -92 58 -120 62 C -128 36 -144 8 -162 -8 Z",
  ];
  const centre = "M-78 -92 C -34 -120 34 -120 78 -92 L 52 90 C 20 108 -20 108 -52 90 Z";
  const segment = (d: string) => `<path d="${d}" fill="url(#crust)" stroke="#8a4513" stroke-width="5" stroke-linejoin="round"/>`;
  const shine = (d: string, w = 11) => `<path d="${d}" fill="none" stroke="#ffe6ad" stroke-width="${w}" stroke-linecap="round" opacity=".75"/>`;
  const crease = (d: string) => `<path d="${d}" fill="none" stroke="#9b521a" stroke-width="5" stroke-linecap="round" opacity=".5"/>`;
  const half = `${left.map(segment).join("")}${shine("M-188 46 Q -170 22 -146 10", 8)}${shine("M-128 -34 Q -102 -62 -68 -74")}${crease("M-132 6 Q -94 -18 -52 -22")}`;
  return `${half}<g transform="scale(-1 1)">${half}</g>${segment(centre)}${shine("M-44 -82 Q 0 -100 44 -82", 14)}${crease("M-64 -34 Q 0 -66 64 -34")}${crease("M-56 22 Q 0 -8 56 22")}`;
}

function loaf(): string {
  const cuts = [-96, -12, 72].map((x) => `<path d="M${x} -72 q 62 38 54 96" fill="none" stroke="#f2cd92" stroke-width="22" stroke-linecap="round"/><path d="M${x + 6} -66 q 54 36 47 84" fill="none" stroke="#8a4c1c" stroke-width="5" stroke-linecap="round" opacity=".6"/>`).join("");
  const flour = Array.from({ length: 70 }, (_, i) => `<circle cx="${((i * 83) % 340) - 170}" cy="${((i * 47) % 130) - 85}" r="${1.5 + (i % 3)}" fill="#fff6e4" opacity=".5"/>`).join("");
  return `<path d="M-205 42 C -210 -68 -112 -122 0 -122 S 210 -68 205 42 C 200 96 112 108 0 108 S -200 96 -205 42 Z" fill="url(#bread)"/>${cuts}${flour}`;
}

function roll(): string {
  return `<circle r="150" fill="url(#crust)"/><path d="M0 0 c 24 -10 40 14 24 34 c -26 30 -76 8 -70 -34 c 8 -58 92 -70 120 -16 c 36 72 -34 144 -108 118 c -96 -34 -98 -176 8 -208 c 62 -18 122 12 136 56" fill="none" stroke="#7a3d12" stroke-width="20" stroke-linecap="round"/><path d="M-104 -34 q 60 42 100 6 t 118 22" fill="none" stroke="url(#cream)" stroke-width="22" stroke-linecap="round"/><path d="M-82 56 q 54 34 96 4 t 92 6" fill="none" stroke="url(#cream)" stroke-width="16" stroke-linecap="round"/>`;
}

function cookie(): string {
  const chips = [[-70, -60, 24], [40, -80, 18], [80, -6, 27], [-20, 6, 21], [-88, 40, 17], [22, 72, 25], [-34, -98, 13], [92, 66, 14]]
    .map(([x = 0, y = 0, r = 0]) => `<path d="M${x - r} ${y} q ${r * 0.3} ${-r * 1.2} ${r * 1.2} ${-r * 0.7} q ${r * 1} ${r * 0.8} ${r * 0.1} ${r * 1.3} q ${-r * 1.1} ${r * 0.6} ${-r * 1.3} ${-r * 0.6} z" fill="#4a230d"/>`)
    .join("");
  return `<path d="M-140 -16 C -138 -100 -66 -148 10 -142 S 146 -82 142 2 S 76 142 -8 140 S -142 72 -140 -16 Z" fill="url(#dough)"/>${chips}`;
}

const strawberry = (x: number, y: number, s: number) =>
  `<g transform="translate(${x} ${y}) scale(${s})"><path d="M0 34 C -34 16 -38 -22 -14 -28 C -6 -31 -2 -26 0 -24 C 2 -26 6 -31 14 -28 C 38 -22 34 16 0 34 Z" fill="url(#berry)"/><path d="M-16 -28 q 16 8 32 0 q -6 -14 -16 -10 q -10 -4 -16 10z" fill="#4f7a34"/></g>`;

function cake(): string {
  const tier = (w: number, top: number, h: number) =>
    `<path d="M${-w} ${top} V ${top + h} A ${w} 34 0 0 0 ${w} ${top + h} V ${top} Z" fill="url(#sponge)"/><ellipse cy="${top}" rx="${w}" ry="34" fill="url(#cream)"/>`;
  const drip = (w: number, top: number) =>
    Array.from({ length: 9 }, (_, i) => {
      const x = -w + 14 + (i * (w * 2 - 28)) / 8;
      const y = top + 34 * Math.sqrt(Math.max(0, 1 - (x / w) ** 2)) - 6;
      return `<path d="M${n(x - 15)} ${n(y)} v ${18 + ((i * 17) % 34)} a 15 15 0 0 0 30 0 v ${-18 - ((i * 17) % 34)} z" fill="#fffaf0"/>`;
    }).join("");
  const flower = (x: number, y: number, s: number, c: string) =>
    `<g transform="translate(${x} ${y}) scale(${s})">${[0, 72, 144, 216, 288].map((r) => `<ellipse transform="rotate(${r})" cy="-17" rx="13" ry="19" fill="${c}"/>`).join("")}<circle r="9" fill="#e0a43c"/></g>`;
  return `<path d="M-250 222 h500 a250 30 0 0 1 -500 0z" fill="#d9c7aa"/><ellipse cy="222" rx="250" ry="34" fill="#f4e9d6"/><path d="M-52 244 L -92 330 H 92 L 52 244 Z" fill="#cdb694"/>
${tier(190, 62, 140)}${drip(190, 62)}${tier(130, -74, 122)}${drip(130, -74)}
<path d="M70 -96 q 56 -38 88 -2 M76 -92 q 46 20 72 54" stroke="#6f8a4f" stroke-width="7" fill="none" stroke-linecap="round"/>
${flower(86, -92, 1.5, "#e9a58c")}${flower(140, -50, 1.05, "#f6d3c4")}${flower(36, -108, 0.95, "#fbe9dc")}${flower(-150, 50, 1.2, "#e9a58c")}${flower(-112, 70, 0.8, "#fbe9dc")}
${strawberry(-62, -104, 0.9)}${strawberry(-18, -92, 1)}`;
}

function cupcake(): string {
  const folds = [-84, -50, -16, 18, 52, 86].map((x) => `<path d="M${x} 36 L ${x * 0.74} 168" stroke="#7c371c" stroke-width="5" opacity=".55"/>`).join("");
  const swirl = [[0, 26, 134, 52], [-4, -24, 108, 48], [4, -70, 78, 42], [-2, -108, 46, 32]]
    .map(([x = 0, y = 0, rx = 0, ry = 0]) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="url(#cream)" stroke="#e4ceac" stroke-width="3"/>`)
    .join("");
  return `<path d="M-120 30 H120 L 88 176 H -88 Z" fill="url(#paper)"/>${folds}${swirl}${strawberry(2, -150, 1.15)}`;
}

/** A cream puff with a transparent background, for the poster layout. */
function puff(): string {
  const swirl = [[0, 40, 206, 66], [-6, -8, 176, 62], [8, -54, 138, 56], [-4, -96, 94, 46], [4, -132, 52, 34]]
    .map(([x = 0, y = 0, rx = 0, ry = 0]) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="url(#cream)" stroke="#ddc29a" stroke-width="3"/><path d="M${x - rx * 0.7} ${y + ry * 0.15} q ${rx * 0.7} ${ry * 0.65} ${rx * 1.4} 0" fill="none" stroke="#d8bb8e" stroke-width="6" stroke-linecap="round" opacity=".7"/>`)
    .join("");
  const noise = (i: number, k: number) => Math.abs(Math.sin(i * k) * 43758.5453) % 1;
  const sugar = Array.from({ length: 80 }, (_, i) => `<circle cx="${n(noise(i + 1, 12.9898) * 360 - 180)}" cy="${n(106 + noise(i + 1, 78.233) * 74)}" r="${n(1.5 + noise(i + 1, 39.425) * 3)}" fill="#fff8ea" opacity=".75"/>`).join("");
  return `<path d="M-236 96 C -246 44 -150 30 0 30 S 246 44 236 96 C 232 176 132 214 0 214 S -232 176 -236 96 Z" fill="url(#crust)"/>${sugar}
<path d="M-214 62 q 54 54 108 14 q 52 56 108 8 q 56 50 108 -4 q 50 36 104 -18" fill="none" stroke="#fff6e6" stroke-width="40" stroke-linecap="round"/>${swirl}
<path d="M-124 -136 C -118 -198 -58 -222 2 -222 S 126 -196 122 -136 C 96 -114 66 -134 36 -118 C 6 -102 -26 -134 -58 -118 C -84 -108 -108 -116 -124 -136 Z" fill="url(#crust)"/><path d="M-78 -184 Q -10 -222 70 -188" fill="none" stroke="#ffe6ad" stroke-width="10" stroke-linecap="round" opacity=".7"/>${[[-62, -158], [-28, -190], [14, -166], [52, -190], [78, -150], [-90, -140], [30, -142]].map(([x = 0, y = 0]) => `<circle cx="${x}" cy="${y}" r="4" fill="#fff8ea" opacity=".85"/>`).join("")}${strawberry(146, 58, 1.6)}${strawberry(-158, 52, 1.35)}`;
}

function doughnut(): string {
  const sprinkles = Array.from({ length: 22 }, (_, i) => {
    const a = (i / 22) * Math.PI * 2;
    const r = 92 + ((i * 37) % 34);
    return `<rect x="${n(Math.cos(a) * r - 11)}" y="${n(Math.sin(a) * r - 4)}" width="22" height="8" rx="4" fill="${["#fff3e4", "#f6c445", "#ff8f80", "#8fd0e4"][i % 4]}" transform="rotate(${(i * 53) % 180} ${n(Math.cos(a) * r)} ${n(Math.sin(a) * r)})"/>`;
  }).join("");
  const ring = (r: number, hole: number) => `M${-r} 0 a${r} ${r} 0 1 0 ${r * 2} 0 a${r} ${r} 0 1 0 ${-r * 2} 0 Z M${-hole} 0 a${hole} ${hole} 0 1 1 ${hole * 2} 0 a${hole} ${hole} 0 1 1 ${-hole * 2} 0 Z`;
  return `<path d="${ring(156, 44)}" fill="url(#dough)" fill-rule="evenodd"/><path d="${ring(134, 60)}" fill="#6b3319" fill-rule="evenodd"/><path d="M-96 -66 Q -40 -128 44 -112" fill="none" stroke="#b9744a" stroke-width="13" stroke-linecap="round" opacity=".8"/>${sprinkles}`;
}

/** A tall stack of filled chocolate cookies, seen slightly from above. */
function stack(): string {
  const layer = (y: number, w: number, shift: number) => {
    const chips = Array.from({ length: 7 }, (_, i) => `<ellipse cx="${n(-w * 0.72 + ((i * 71 + y * 3 + 900) % (w * 1.44)))}" cy="${y - 20 + ((i * 29) % 52)}" rx="${13 + (i % 3) * 4}" ry="${9 + (i % 2) * 4}" fill="#2a1006"/>`).join("");
    return `<g transform="translate(${shift} 0)"><path d="M${-w} ${y - 12} C ${-w - 8} ${y + 44} ${-w * 0.6} ${y + 62} 0 ${y + 62} S ${w + 8} ${y + 44} ${w} ${y - 12} Z" fill="#6a351a"/><ellipse cy="${y - 14}" rx="${w}" ry="46" fill="#93502a"/><path d="M${-w * 0.7} ${y - 38} Q 0 ${y - 64} ${w * 0.7} ${y - 36}" fill="none" stroke="#b97344" stroke-width="10" stroke-linecap="round" opacity=".7"/>${chips}</g>`;
  };
  const filling = (y: number, w: number, shift: number) =>
    `<g transform="translate(${shift} 0)"><path d="M${-w} ${y} q ${w * 0.18} 44 ${w * 0.36} 12 q ${w * 0.1} 62 ${w * 0.3} 14 q ${w * 0.3} 30 ${w * 0.62} 6 q ${w * 0.14} 54 ${w * 0.34} 2 q ${w * 0.2} 8 ${w * 0.38} -34 q ${-w} ${-46} ${-w * 2} 0 z" fill="#f3d9a8"/></g>`;
  return `${layer(190, 196, 6)}${filling(128, 168, 4)}${layer(70, 188, -14)}${filling(10, 160, -10)}${layer(-50, 192, 12)}${filling(-112, 158, 10)}${layer(-170, 176, -6)}`;
}

const ITEMS = { croissant, loaf, roll, cookie, cake, cupcake, puff, doughnut, stack };
type Item = keyof typeof ITEMS;

interface Backdrop {
  top: string;
  bottom: string;
  /** Table or board colour; empty for a plain studio background. */
  table?: string;
}

interface Piece {
  item: Item;
  x: number;
  y: number;
  s: number;
  turn?: number;
}

function scene(w: number, h: number, back: Backdrop | null, pieces: Piece[]): string {
  const ground = back
    ? `<linearGradient id="back" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${back.top}"/><stop offset="1" stop-color="${back.bottom}"/></linearGradient><rect width="${w}" height="${h}" fill="url(#back)"/><ellipse cx="${w * 0.28}" cy="${h * 0.16}" rx="${w * 0.42}" ry="${h * 0.3}" fill="#ffffff" opacity=".16" filter="url(#blur)"/>${back.table ? `<rect y="${h * 0.68}" width="${w}" height="${h * 0.32}" fill="${back.table}"/><rect y="${h * 0.68}" width="${w}" height="10" fill="#ffffff" opacity=".28"/>` : ""}`
    : "";
  const drawn = pieces
    .map((p) => `${back ? shadow(p.x, p.y + 175 * p.s, 215 * p.s, 34 * p.s) : ""}${place(p.x, p.y, p.s, ITEMS[p.item](), p.turn)}`)
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${DEFS}${ground}${drawn}</svg>`;
}

const single = (item: Item, back: Backdrop | null, w = 1000, h = 1000, scale = 1.75) => scene(w, h, back, [{ item, x: w / 2, y: h / 2, s: scale * (item === "cake" ? 0.78 : 1) * (back ? 1 : 0.95) }]);

export const BAKERY_PRODUCTS: Record<string, { name: string; item: Item }[]> = {
  "bakery-celebration": [
    { name: "Sample Celebration Cake", item: "cake" },
    { name: "Sample Cream Cupcake", item: "cupcake" },
    { name: "Sample Choco Cookie", item: "cookie" },
    { name: "Sample Butter Croissant", item: "croissant" },
  ],
  "bakery-hearth": [
    { name: "Sample Country Loaf", item: "loaf" },
    { name: "Sample Butter Croissant", item: "croissant" },
    { name: "Sample Cinnamon Roll", item: "roll" },
    { name: "Sample Choco Cookie", item: "cookie" },
  ],
  "bakery-cocoa": [
    { name: "Sample Cupcakes", item: "cupcake" },
    { name: "Sample Peanut Cookies", item: "cookie" },
    { name: "Sample Doughnuts", item: "doughnut" },
    { name: "Sample Pastries", item: "croissant" },
  ],
  "bakery-pop": [
    { name: "Sample Cream Cupcake", item: "cupcake" },
    { name: "Sample Cinnamon Roll", item: "roll" },
    { name: "Sample Choco Cookie", item: "cookie" },
    { name: "Sample Butter Croissant", item: "croissant" },
  ],
};

const LOOKS: Record<string, { product: Backdrop | null; wide: Backdrop; hero: string }> = {
  "bakery-celebration": {
    product: { top: "#f6ead8", bottom: "#e7d2b4" },
    wide: { top: "#efe0ca", bottom: "#dcc2a0", table: "#b98f6a" },
    hero: scene(1600, 1280, { top: "#efe2cd", bottom: "#d9bf9b", table: "#a9805d" }, [
      { item: "cake", x: 780, y: 600, s: 1.75 },
      { item: "cupcake", x: 1340, y: 960, s: 0.9 },
      { item: "cookie", x: 270, y: 1030, s: 0.72, turn: -14 },
    ]),
  },
  "bakery-hearth": {
    product: { top: "#8a5a35", bottom: "#4a2c18" },
    wide: { top: "#6b4226", bottom: "#38200f", table: "url(#wood)" },
    hero: scene(1600, 1200, { top: "#5f3a22", bottom: "#2e190c", table: "url(#wood)" }, [
      { item: "loaf", x: 520, y: 580, s: 2, turn: -6 },
      { item: "roll", x: 1030, y: 800, s: 0.9 },
      { item: "croissant", x: 540, y: 950, s: 1.15, turn: 6 },
      { item: "cookie", x: 150, y: 960, s: 0.78, turn: 20 },
      { item: "cookie", x: 1330, y: 360, s: 0.7, turn: -20 },
    ]),
  },
  "bakery-cocoa": {
    product: null,
    wide: { top: "#5a2f1f", bottom: "#2d150e", table: "#8a5334" },
    hero: scene(1000, 1000, null, [{ item: "stack", x: 500, y: 520, s: 1.9 }]),
  },
  "bakery-pop": {
    product: { top: "#ffb27a", bottom: "#ee6a2c" },
    wide: { top: "#ffc89a", bottom: "#f5813f", table: "#c9471a" },
    hero: scene(1200, 1060, null, [{ item: "puff", x: 600, y: 548, s: 2.3 }]),
  },
};

export function bakeryArt(templateId: string): [string, string][] {
  const look = LOOKS[templateId];
  const products = BAKERY_PRODUCTS[templateId];
  if (!look || !products) return [];
  const wide = (pieces: Piece[], w: number, h: number) => scene(w, h, look.wide, pieces);
  return [
    ["hero.svg", look.hero],
    [
      "about.svg",
      wide(
        [
          { item: "loaf", x: 420, y: 520, s: 1.15 },
          { item: "cupcake", x: 880, y: 540, s: 1.1 },
          { item: "croissant", x: 640, y: 770, s: 0.9 },
        ],
        1200,
        960,
      ),
    ],
    ["work-1.svg", wide([{ item: "cake", x: 500, y: 470, s: 1.2 }], 1000, 1000)],
    ["work-2.svg", wide([{ item: "croissant", x: 500, y: 430, s: 1.7 }], 1000, 750)],
    ["work-3.svg", wide([{ item: "roll", x: 500, y: 520, s: 1.5 }, { item: "cookie", x: 520, y: 960, s: 1.1, turn: 24 }], 1000, 1250)],
    ...products.map((p, i): [string, string] => [`product-${i + 1}.svg`, single(p.item, look.product)]),
  ];
}
