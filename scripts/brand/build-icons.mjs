#!/usr/bin/env node
// Builds the favicon and app-icon set from the white spade mark, centred on a
// #0F1F3D square: 16, 32, 180 (Apple touch), 192 and 512 px.
//
// Uses the playwright-core dependency the repo already has, driving the installed
// Chrome to draw each size on a canvas. No image library needed. Run from the repo
// root after the mark changes:
//
//   node scripts/brand/build-icons.mjs

import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { chromium } from "playwright-core";

const MARK = path.resolve("assets/brand/all-aces-mark-white.png");
const OUT_DIR = path.resolve("assets/brand");
const BG = "#0F1F3D";
// The mark's height as a share of the square. Small sizes get more of the square
// so the spade stays legible at 16 px.
const SIZES = [
  { size: 16, file: "favicon-16.png", fill: 0.86 },
  { size: 32, file: "favicon-32.png", fill: 0.8 },
  { size: 180, file: "apple-touch-icon.png", fill: 0.66 },
  { size: 192, file: "icon-192.png", fill: 0.66 },
  { size: 512, file: "icon-512.png", fill: 0.66 },
];

const markDataUrl = `data:image/png;base64,${readFileSync(MARK).toString("base64")}`;

const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage();
  const results = await page.evaluate(
    async ({ markDataUrl, sizes, bg }) => {
      const img = new Image();
      img.src = markDataUrl;
      await img.decode();
      return sizes.map(({ size, file, fill }) => {
        const c = document.createElement("canvas");
        c.width = c.height = size;
        const g = c.getContext("2d");
        g.fillStyle = bg;
        g.fillRect(0, 0, size, size);
        g.imageSmoothingQuality = "high";
        const h = size * fill;
        const w = h * (img.naturalWidth / img.naturalHeight);
        g.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
        return { file, data: c.toDataURL("image/png").split(",")[1] };
      });
    },
    { markDataUrl, sizes: SIZES, bg: BG },
  );
  for (const { file, data } of results) {
    writeFileSync(path.join(OUT_DIR, file), Buffer.from(data, "base64"));
    console.log(`wrote assets/brand/${file}`);
  }
} finally {
  await browser.close();
}
