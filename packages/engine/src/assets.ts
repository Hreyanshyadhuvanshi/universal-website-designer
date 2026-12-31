/** Image processing: validate, re-encode to WebP, create responsive sizes and deduplicate. */
import { existsSync, mkdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import type { Asset } from "@uwe/site-kit/schema";
import sharp from "sharp";
import { sha256, slugify, writeFileAtomic } from "./paths";

export const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
const ALLOWED = new Set(["jpeg", "png", "webp", "avif", "gif", "svg", "tiff"]);
const WIDTHS = [480, 960, 1600];

export interface ProcessedImage {
  key: string;
  asset: Asset;
}

/**
 * The picture shown beside a link in WhatsApp, Facebook and the like: a JPEG of 1200 × 630. A wide photograph
 * fills it; anything else is shown whole on the website's background, so that no product or logo is cut.
 */
export async function shareImage(publicDir: string, asset: Asset, background: string): Promise<string> {
  const picture = sharp(readFileSync(join(publicDir, asset.src)));
  const wide = !asset.cutout && asset.width / asset.height >= 1.2;
  const size = { width: 1200, height: 630 };
  const out = wide
    ? await picture.resize({ ...size, fit: "cover", position: "attention" }).jpeg({ quality: 80, mozjpeg: true }).toBuffer()
    : await picture.flatten({ background }).resize(1080, 550, { fit: "inside", withoutEnlargement: true }).toBuffer().then((small) => sharp({ create: { ...size, channels: 3, background } }).composite([{ input: small }]).jpeg({ quality: 80, mozjpeg: true }).toBuffer());
  const src = asset.src.replace(/-\d+\.webp$/, "-share.jpg");
  writeFileAtomic(join(publicDir, src), out);
  return src;
}

/** The same for a website without a logo: a card with its name and tagline in its colours. The letters are drawn here, on the agency's computer. */
export async function shareCard(publicDir: string, name: string, tagline: string, colors: { bg: string; text: string; muted: string; primary: string }): Promise<string> {
  const words = (value: string, height: number, color: string, weight: string) =>
    sharp({ text: { text: `<span foreground="${color}">${value.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</span>`, width: 1000, height, rgba: true, font: `Segoe UI, Nirmala UI, Noto Sans ${weight}` } })
      .png()
      .toBuffer({ resolveWithObject: true });
  const title = await words(name, 170, colors.text, "bold");
  const line = tagline.trim() ? await words(tagline, 80, colors.muted, "") : null;
  const top = Math.round((630 - title.info.height - (line ? 36 + line.info.height : 0)) / 2);
  const band = { create: { width: 1200, height: 18, channels: 3 as const, background: colors.primary } };
  const card = sharp({ create: { width: 1200, height: 630, channels: 3, background: colors.bg } }).composite([
    { input: band, left: 0, top: 0 },
    { input: title.data, left: 100, top },
    ...(line ? [{ input: line.data, left: 100, top: top + title.info.height + 36 }] : []),
  ]);
  const src = "assets/share-card.jpg";
  mkdirSync(join(publicDir, "assets"), { recursive: true });
  writeFileAtomic(join(publicDir, src), await card.jpeg({ quality: 85, mozjpeg: true }).toBuffer());
  return src;
}

/** SVG is rasterised, so scripts inside an uploaded SVG never reach the website. */
export async function processImage(originalsDir: string, fileName: string, publicDir: string, alt: Asset["alt"], maxWidth = 1600): Promise<ProcessedImage> {
  const source = join(originalsDir, fileName);
  if (!existsSync(source)) throw new Error(`Image "${fileName}" was not found in the project's originals folder`);
  if (statSync(source).size > MAX_IMAGE_BYTES) throw new Error(`Image "${fileName}" is larger than 15 MB`);
  const bytes = readFileSync(source);
  const meta = await sharp(bytes, { limitInputPixels: 50_000_000 }).metadata();
  if (!meta.format || !ALLOWED.has(meta.format)) throw new Error(`"${fileName}" is not a supported image`);
  const hash = sha256(bytes).slice(0, 10);
  const key = `img-${hash}`;
  const base = `${slugify(fileName.replace(/\.[^.]+$/, ""), "image")}-${hash}`;
  const cutout = meta.hasAlpha ? !(await sharp(bytes).stats()).isOpaque : false;
  const sourceWidth = meta.autoOrient?.width ?? meta.width ?? maxWidth;
  const largest = Math.min(sourceWidth, maxWidth);
  const widths = [...WIDTHS.filter((w) => w < largest), largest];
  mkdirSync(join(publicDir, "assets"), { recursive: true });
  const variants: Asset["variants"] = [];
  let height = 0;
  for (const width of widths) {
    const out = await sharp(bytes).rotate().resize({ width, withoutEnlargement: true }).webp({ quality: 80 }).toBuffer({ resolveWithObject: true });
    const src = `assets/${base}-${width}.webp`;
    writeFileAtomic(join(publicDir, src), out.data);
    variants.push({ src, width: out.info.width });
    height = out.info.height;
  }
  const top = variants.at(-1) as Asset["variants"][number];
  return { key, asset: { src: top.src, width: top.width, height, variants: variants.length > 1 ? variants : [], alt, license: "customer-supplied", cutout } };
}
