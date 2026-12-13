#!/usr/bin/env node
/**
 * Builds the brand images from the untouched originals in ../survey-designs/brand/source/:
 *   mile-dial-original.png          the Mile & Dial logo as supplied (cream on navy, with tagline)
 *   vyaptix-logo-dark-original.png  the VyaptIX logo on black
 *
 * Output (../survey-designs/brand/, then copied to public/brand/ by sync-survey.mjs):
 *   mile-dial-lockup-cream.png     the supplied artwork with its navy background made transparent (for dark surfaces)
 *   mile-dial-wordmark-cream.png   wordmark without the tagline, transparent (for dark surfaces)
 *   mile-dial-wordmark-ink.png     wordmark with the cream ink swapped for the logo's own navy (for light surfaces)
 *   mile-dial-icon.png             the ampersand on navy, square (browser tab icon; also written to app/icon.png)
 *   vyaptix-logo.png               the VyaptIX logo with the black background made transparent
 *
 * Background removal is an exact "un-blend": pixel = bg·(1−a) + ink·a, solved for a and ink,
 * so each image looks the same as the original when placed back on its own background.
 */
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const here = dirname(fileURLToPath(import.meta.url));
const brand = resolve(here, "..", "..", "survey-designs", "brand");
const src = resolve(brand, "source");
mkdirSync(brand, { recursive: true });

const NAVY = [5, 14, 33]; // the logo's background, sampled at its corners
const CREAM = [250, 243, 229]; // the logo's ink, averaged over the letters
const clamp = (v, lo = 0, hi = 255) => Math.min(hi, Math.max(lo, v));

async function raw(file) {
  const { data, info } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height };
}

/** Un-blends `bg` out of an RGB image. `full` is the ink colour that should come out fully opaque. */
function unblend({ data, w, h }, bg, full, { floor = 0.05, recolor } = {}) {
  const out = Buffer.alloc(w * h * 4);
  for (let i = 0, o = 0; i < data.length; i += 3, o += 4) {
    let a = 0;
    for (let c = 0; c < 3; c++) a = Math.max(a, (data[i + c] - bg[c]) / (full[c] - bg[c]));
    a = a <= floor ? 0 : clamp((a - floor) / (1 - floor), 0, 1);
    let rgb = [0, 0, 0];
    if (a > 0) for (let c = 0; c < 3; c++) rgb[c] = clamp(bg[c] + (data[i + c] - bg[c]) / a);
    if (a > 0 && recolor) rgb = recolor(rgb);
    out[o] = rgb[0];
    out[o + 1] = rgb[1];
    out[o + 2] = rgb[2];
    out[o + 3] = Math.round(a * 255);
  }
  return sharp(out, { raw: { width: w, height: h, channels: 4 } });
}

/** Bounding box of everything that is not background, optionally limited to a row range. */
function bbox({ data, w, h }, bg, y0 = 0, y1 = h - 1, x0 = 0, x1 = w - 1) {
  const b = { left: w, top: h, right: -1, bottom: -1 };
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      const i = (y * w + x) * 3;
      if (Math.abs(data[i] - bg[0]) + Math.abs(data[i + 1] - bg[1]) + Math.abs(data[i + 2] - bg[2]) > 90) {
        if (x < b.left) b.left = x;
        if (x > b.right) b.right = x;
        if (y < b.top) b.top = y;
        if (y > b.bottom) b.bottom = y;
      }
    }
  return b;
}
const pad = (b, p, w, h) => {
  const left = Math.max(0, b.left - p);
  const top = Math.max(0, b.top - p);
  return { left, top, width: Math.min(w, b.right + p + 1) - left, height: Math.min(h, b.bottom + p + 1) - top };
};

// ---------- Mile & Dial ----------
const md = await raw(resolve(src, "mile-dial-original.png"));
const all = bbox(md, NAVY);
// Rows with no ink separate the wordmark from the tagline: find the gap.
let gap = -1;
for (let y = all.top; y <= all.bottom && gap < 0; y++) {
  const row = bbox(md, NAVY, y, y);
  if (row.right < 0) gap = y;
}
if (gap < 0) throw new Error("build-brand: no gap found between wordmark and tagline");
const word = bbox(md, NAVY, all.top, gap - 1);

const mdCream = unblend(md, NAVY, CREAM);
const mdCreamBuf = await mdCream.png().toBuffer();
await sharp(mdCreamBuf).extract(pad(all, 8, md.w, md.h)).resize({ width: 900 }).png().toFile(resolve(brand, "mile-dial-lockup-cream.png"));
await sharp(mdCreamBuf).extract(pad(word, 8, md.w, md.h)).resize({ width: 900 }).png().toFile(resolve(brand, "mile-dial-wordmark-cream.png"));

// Light surfaces: the cream ink becomes the logo's own navy; the cyan mark keeps its colour.
const isCyan = ([r, , b]) => b - r > 90;
const mdInk = unblend(md, NAVY, CREAM, { recolor: (rgb) => (isCyan(rgb) ? [8, 178, 214] : NAVY) });
await sharp(await mdInk.png().toBuffer()).extract(pad(word, 8, md.w, md.h)).resize({ width: 900 }).png().toFile(resolve(brand, "mile-dial-wordmark-ink.png"));

// Icon: the ampersand is the only ink above the capitals. Find its columns, then take a square on navy.
const capTop = (() => {
  // first row where ink spans most of the wordmark width = top of the capitals
  for (let y = word.top; y <= word.bottom; y++) {
    const r = bbox(md, NAVY, y, y);
    if (r.right - r.left > (word.right - word.left) * 0.8) return y;
  }
  return word.top;
})();
const ampTop = bbox(md, NAVY, word.top, capTop - 4);
const amp = bbox(md, NAVY, word.top, word.bottom, ampTop.left - 70, ampTop.right + 6);
const side = Math.max(amp.right - amp.left, amp.bottom - amp.top) + 90;
const cxA = Math.round((amp.left + amp.right) / 2);
const cyA = Math.round((amp.top + amp.bottom) / 2);
const iconBox = { left: clamp(cxA - side / 2, 0, md.w - side) | 0, top: clamp(cyA - side / 2, 0, md.h - side) | 0, width: side, height: side };
console.log("build-brand: wordmark", word, "ampersand", amp, "icon", iconBox);
// Paint everything outside the ampersand navy, so no slivers of the neighbouring letters or the tagline remain.
const iconPx = Buffer.alloc(side * side * 3);
for (let y = 0; y < side; y++)
  for (let x = 0; x < side; x++) {
    const sx = iconBox.left + x;
    const sy = iconBox.top + y;
    const inside = sx >= amp.left - 6 && sx <= amp.right + 6 && sy >= amp.top - 6 && sy <= amp.bottom + 6;
    const i = (sy * md.w + sx) * 3;
    for (let c = 0; c < 3; c++) iconPx[(y * side + x) * 3 + c] = inside ? md.data[i + c] : NAVY[c];
  }
await sharp(iconPx, { raw: { width: side, height: side, channels: 3 } }).resize(256, 256).png().toFile(resolve(brand, "mile-dial-icon.png"));
// The dashboard's tab icon (Next.js app/icon.png convention). Tracked in git, unlike public/brand/.
await sharp(iconPx, { raw: { width: side, height: side, channels: 3 } }).resize(256, 256).png().toFile(resolve(here, "..", "app", "icon.png"));

// ---------- VyaptIX ----------
const vx = await raw(resolve(src, "vyaptix-logo-dark-original.png"));
const vxBox = pad(bbox(vx, [0, 0, 0]), 24, vx.w, vx.h);
await sharp(await unblend(vx, [0, 0, 0], [255, 255, 255], { floor: 0.07 }).png().toBuffer())
  .extract(vxBox)
  .resize({ width: 480 })
  .png()
  .toFile(resolve(brand, "vyaptix-logo.png"));

console.log("build-brand: wrote 5 images to", brand);
