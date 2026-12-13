#!/usr/bin/env node
/**
 * Builds the brand images from the untouched original in ../survey-designs/brand/source/:
 *   dial-mile-original.png   the Dial&Mile logo as supplied on 13 Dec 2026 (cream on navy, with tagline).
 *                            (mile-dial-original.png, the first logo from when the brand was
 *                            "Mile & Dial", is kept there as a record. Nothing uses it.)
 *
 * Output (../survey-designs/brand/, then copied to public/brand/ by sync-survey.mjs):
 *   dial-mile-lockup-cream.png          wordmark + tagline, cream, transparent (footer, on the navy panel)
 *   dial-mile-wordmark-blue.png         wordmark in brand blue, transparent (top-left, light theme)
 *   dial-mile-wordmark-blue-on-dark.png wordmark in a lighter blue, transparent (top-left, dark theme)
 *   dial-mile-icon.png                  the ampersand on navy, square (browser tab icon; also app/icon.png)
 *
 * Background removal is an "un-blend": pixel = bg·(1−a) + ink·a, solved for a and ink.
 * SWAP_WORDS can swap the two words around the ampersand (it was tried on 13 Dec 2026, when the
 * name was briefly thought to be "Mile&Dial"). It is off: the logo is used exactly as supplied.
 */
import { mkdirSync, rmSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const here = dirname(fileURLToPath(import.meta.url));
const brand = resolve(here, "..", "..", "survey-designs", "brand");
const src = resolve(brand, "source");
mkdirSync(brand, { recursive: true });

const SWAP_WORDS = false;
const NAVY = [6, 24, 44]; // the logo's background (median of its border)
const CREAM = [253, 242, 220]; // the logo's ink, averaged over the letters
const BLUE = [27, 79, 214]; // #1B4FD6: letters on light surfaces
const BLUE_ON_DARK = [122, 176, 255]; // #7AB0FF: letters on dark surfaces
const CYAN_ON_LIGHT = [8, 178, 214]; // the watch hand, deepened for light surfaces
const SWAPPED_GAPS = [10, 12]; // px before and after the ampersand when the words are swapped
const clamp = (v, lo = 0, hi = 255) => Math.min(hi, Math.max(lo, v));

const { data, info } = await sharp(resolve(src, "dial-mile-original.png")).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const W = info.width;
const H = info.height;
const isInk = (x, y) => {
  const i = (y * W + x) * 3;
  return Math.abs(data[i] - NAVY[0]) + Math.abs(data[i + 1] - NAVY[1]) + Math.abs(data[i + 2] - NAVY[2]) > 90;
};
/** Runs of consecutive indices in [from, to] for which test(i) is true. */
function runs(from, to, test) {
  const out = [];
  let s = -1;
  for (let i = from; i <= to + 1; i++) {
    const on = i <= to && test(i);
    if (on && s < 0) s = i;
    if (!on && s >= 0) {
      out.push([s, i - 1]);
      s = -1;
    }
  }
  return out;
}
const rowHasInk = (y, x0 = 0, x1 = W - 1) => {
  for (let x = x0; x <= x1; x++) if (isInk(x, y)) return true;
  return false;
};

// Rows: the wordmark block, then the tagline block.
const rowRuns = runs(0, H - 1, (y) => rowHasInk(y));
if (rowRuns.length !== 2) throw new Error(`build-brand: expected wordmark + tagline, found ${rowRuns.length} blocks`);
const [wordRows, tagRows] = rowRuns;
// Columns inside the wordmark: glyph groups separated by empty columns.
const colRuns = runs(0, W - 1, (x) => {
  for (let y = wordRows[0]; y <= wordRows[1]; y++) if (isInk(x, y)) return true;
  return false;
});
// The ampersand is the group that holds the cyan watch hand.
const hasCyan = ([x0, x1]) => {
  for (let y = wordRows[0]; y <= wordRows[1]; y++)
    for (let x = x0; x <= x1; x++) {
      const i = (y * W + x) * 3;
      if (data[i + 2] - data[i] > 120 && data[i + 1] > 150) return true;
    }
  return false;
};
const ampIdx = colRuns.findIndex(hasCyan);
if (ampIdx <= 0 || ampIdx >= colRuns.length - 1) throw new Error("build-brand: ampersand not found between two words");
const amp = colRuns[ampIdx];
const leftWord = [colRuns[0][0], colRuns[ampIdx - 1][1]]; // as supplied: "Dial"
const rightWord = [colRuns[ampIdx + 1][0], colRuns[colRuns.length - 1][1]]; // as supplied: "Mile"
const tagCols = runs(0, W - 1, (x) => {
  for (let y = tagRows[0]; y <= tagRows[1]; y++) if (isInk(x, y)) return true;
  return false;
});
const tag = [tagCols[0][0], tagCols[tagCols.length - 1][1]];

/** Un-blended RGBA of the whole image. `recolor` maps the ink colour of each visible pixel. */
function rgba(recolor) {
  const out = Buffer.alloc(W * H * 4);
  const floor = 0.06;
  for (let i = 0, o = 0; i < data.length; i += 3, o += 4) {
    let a = 0;
    for (let c = 0; c < 3; c++) a = Math.max(a, (data[i + c] - NAVY[c]) / (CREAM[c] - NAVY[c]));
    a = a <= floor ? 0 : clamp((a - floor) / (1 - floor), 0, 1);
    if (a === 0) continue;
    let rgb = [0, 1, 2].map((c) => clamp(NAVY[c] + (data[i + c] - NAVY[c]) / a));
    if (recolor) rgb = recolor(rgb);
    out[o] = rgb[0];
    out[o + 1] = rgb[1];
    out[o + 2] = rgb[2];
    out[o + 3] = Math.round(a * 255);
  }
  return out;
}
const isCyan = ([r, g, b]) => b - r > 90 && g > 120;

/** Lays the pieces out on a transparent canvas of the source size; returns the canvas and the wordmark box. */
function compose(px) {
  const canvas = Buffer.alloc(W * H * 4);
  const blit = ([x0, x1], [y0, y1], dx) => {
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const s = (y * W + x) * 4;
        if (px[s + 3] === 0) continue;
        const d = (y * W + x + dx) * 4;
        px.copy(canvas, d, s, s + 4);
      }
  };
  const width = (r) => r[1] - r[0] + 1;
  const first = SWAP_WORDS ? rightWord : leftWord;
  const last = SWAP_WORDS ? leftWord : rightWord;
  // As supplied: keep the artwork's own spacing.
  const [GAP_BEFORE_AMP, GAP_AFTER_AMP] = SWAP_WORDS ? SWAPPED_GAPS : [amp[0] - leftWord[1] - 1, rightWord[0] - amp[1] - 1];
  const total = width(first) + GAP_BEFORE_AMP + width(amp) + GAP_AFTER_AMP + width(last);
  const start = Math.round((W - total) / 2);
  let x = start;
  blit(first, wordRows, x - first[0]);
  x += width(first) + GAP_BEFORE_AMP;
  const ampAt = x;
  blit(amp, wordRows, x - amp[0]);
  x += width(amp) + GAP_AFTER_AMP;
  blit(last, wordRows, x - last[0]);
  // Tagline: centred under the wordmark.
  blit(tag, tagRows, Math.round((W - width(tag)) / 2) - tag[0]);
  return {
    canvas,
    word: { left: start, top: wordRows[0], right: start + total - 1, bottom: wordRows[1] },
    all: { left: Math.min(start, Math.round((W - width(tag)) / 2)), top: wordRows[0], right: Math.max(start + total - 1, Math.round((W + width(tag)) / 2)), bottom: tagRows[1] },
    ampBox: { left: ampAt, top: wordRows[0], right: ampAt + width(amp) - 1, bottom: wordRows[1] },
  };
}
const pad = (b, p) => {
  const left = Math.max(0, b.left - p);
  const top = Math.max(0, b.top - p);
  return { left, top, width: Math.min(W, b.right + p + 1) - left, height: Math.min(H, b.bottom + p + 1) - top };
};
const png = (buf) => sharp(buf, { raw: { width: W, height: H, channels: 4 } });

const cream = compose(rgba());
await png(cream.canvas).extract(pad(cream.all, 8)).resize({ width: 900 }).png().toFile(resolve(brand, "dial-mile-lockup-cream.png"));

const blue = compose(rgba((rgb) => (isCyan(rgb) ? CYAN_ON_LIGHT : BLUE)));
await png(blue.canvas).extract(pad(blue.word, 8)).resize({ width: 900 }).png().toFile(resolve(brand, "dial-mile-wordmark-blue.png"));

const sky = compose(rgba((rgb) => (isCyan(rgb) ? rgb : BLUE_ON_DARK)));
await png(sky.canvas).extract(pad(sky.word, 8)).resize({ width: 900 }).png().toFile(resolve(brand, "dial-mile-wordmark-blue-on-dark.png"));

// Icon: the ampersand (with its watch hand) centred on a navy square.
const a = cream.ampBox;
const side = Math.max(a.right - a.left, a.bottom - a.top) + 110;
const ampPng = await png(cream.canvas).extract({ left: a.left, top: a.top, width: a.right - a.left + 1, height: a.bottom - a.top + 1 }).png().toBuffer();
const icon = await sharp({ create: { width: side, height: side, channels: 3, background: { r: NAVY[0], g: NAVY[1], b: NAVY[2] } } })
  .composite([{ input: ampPng, gravity: "center" }])
  .png()
  .toBuffer();
await sharp(icon).resize(256, 256).png().toFile(resolve(brand, "dial-mile-icon.png"));
// The dashboard's tab icon (Next.js app/icon.png convention).
await sharp(icon).resize(256, 256).png().toFile(resolve(here, "..", "app", "icon.png"));

// Images from the first logo ("Mile & Dial") and the VyaptIX mark, which nothing uses any more.
for (const old of [
  "mile-dial-wordmark-cream.png",
  "mile-dial-wordmark-ink.png",
  "mile-dial-lockup-cream.png",
  "mile-dial-wordmark-blue.png",
  "mile-dial-wordmark-blue-on-dark.png",
  "mile-dial-icon.png",
  "vyaptix-logo.png",
])
  rmSync(resolve(brand, old), { force: true });

console.log("build-brand: words", SWAP_WORDS ? "swapped" : "as supplied (Dial&Mile)", "| wordmark", cream.word, "| wrote 4 images to", brand);
