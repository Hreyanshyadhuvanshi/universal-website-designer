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
