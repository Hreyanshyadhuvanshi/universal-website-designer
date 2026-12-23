/** Original flat drawings for the gym design preview and demo: barbell, kettlebell and plates. */
const INK = "#0f1012";
const STEEL = "#c9ccd3";
const HOT = "#ff5a1f";

const frame = (w: number, h: number, body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 800 800" preserveAspectRatio="xMidYMid slice"><rect width="800" height="800" fill="#1b1d21"/><path d="M0 620H800V800H0Z" fill="${INK}"/><path d="M430 0H640L330 620H120Z" fill="${HOT}" opacity=".16"/>${body}<text x="400" y="165" text-anchor="middle" font-family="sans-serif" font-size="30" font-weight="700" letter-spacing="6" fill="${STEEL}">SAMPLE ARTWORK</text></svg>`;

const plate = (x: number, y: number, r: number) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${INK}" stroke="${STEEL}" stroke-width="${r / 12}"/><circle cx="${x}" cy="${y}" r="${r * 0.62}" fill="none" stroke="${HOT}" stroke-width="${r / 14}"/><circle cx="${x}" cy="${y}" r="${r * 0.14}" fill="${STEEL}"/>`;

const barbell = `<rect x="60" y="488" width="680" height="24" rx="12" fill="${STEEL}"/>${plate(175, 500, 135)}${plate(625, 500, 135)}`;
const kettlebell = (x: number, y: number, s: number) =>
  `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-75 -55C-105 -215 105 -215 75 -55" fill="none" stroke="${STEEL}" stroke-width="38"/><circle r="120" fill="${HOT}"/><rect x="-70" y="95" width="140" height="30" rx="8" fill="${HOT}"/><circle r="52" fill="${INK}"/></g>`;
const stack = (x: number) => [0, 1, 2, 3].map((i) => `<rect x="${x - 150 + i * 14}" y="${570 - i * 68}" width="${300 - i * 28}" height="56" rx="16" fill="${i % 2 ? HOT : STEEL}"/>`).join("");

export function gymArt(templateId: string): [string, string][] {
  if (templateId !== "gym-ironclad") return [];
  return [
    ["hero.svg", frame(1100, 1180, `<g transform="translate(72 -40) scale(.82)">${barbell}</g>${kettlebell(510, 575, 0.95)}`)],
    ["about.svg", frame(1200, 960, `${stack(400)}${kettlebell(640, 560, 0.6)}`)],
    ["work-1.svg", frame(1000, 1000, kettlebell(400, 500, 1.5))],
    ["work-2.svg", frame(1000, 750, barbell)],
    ["work-3.svg", frame(1000, 1250, stack(400))],
  ];
}
