// Exports the integration's brand images (custom_components/meihumiditycontrol/brand/)
// from the logo's SVG sources in docs/design/: the icons from mark.svg, the logos
// from wordmark.svg, light and dark. It also exports the README's logo,
// docs/design/readme-logo.png. Run with `npm run brand`.
//
// It renders with the Chromium Playwright pins in package-lock.json, so the PNGs
// come out the same byte for byte; CI re-runs it and fails on any diff.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { chromium } from "@playwright/test";

const DESIGN = new URL("../../docs/design/", import.meta.url);
const BRAND = new URL("../../custom_components/meihumiditycontrol/brand/", import.meta.url);

// The SVGs' blue is light-dark(#1F6FB2, #5AB0F0) and their neutral parts are
// currentColor, so each theme fixes them: the colour scheme picks the blue, and
// the neutral is Home Assistant's primary text colour on that theme.
const THEMES = [
  { prefix: "", scheme: "light", neutral: "#212121" },
  { prefix: "dark_", scheme: "dark", neutral: "#E1E1E1" },
];

// Sizes from the home-assistant/brands image spec: icons square, 256 and 512 px;
// logos landscape, shortest side 128 to 256 px (and 256 to 512 px at @2x). Each
// entry is the 1x image; its @2x is exactly double it.
const IMAGES = [
  { name: "icon", source: "mark.svg", square: true, shortSide: 256 },
  { name: "logo", source: "wordmark.svg", square: false, shortSide: 128 },
];
// The README's logo, one image for GitHub's and HACS's light and dark themes
// (HACS shows both of a light/dark pair): the light logo on a white rounded
// tile, so it reads on either. Sizes are px; the drawing is 192 high.
const README_LOGO = {
  file: new URL("readme-logo.png", DESIGN),
  theme: THEMES[0],
  height: 192,
  padding: { block: 56, inline: 72 },
  radius: 40,
};
const SCALES = [
  { suffix: "", factor: 1 },
  { suffix: "@2x", factor: 2 },
];

// The measuring render is this many px per viewBox unit, so the trimmed edges are
// found to well under a pixel of the largest export.
const MEASURE_SCALE = 16;

const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 1 });
await mkdir(BRAND, { recursive: true });

for (const theme of THEMES) {
  for (const image of IMAGES) {
    const svg = await readFile(new URL(image.source, DESIGN), "utf8");
    const box = await trimmedBox(svg, theme, image.square);
    const width1x = image.square
      ? image.shortSide
      : Math.round((image.shortSide * box.width) / box.height);
    for (const scale of SCALES) {
      const name = `${theme.prefix}${image.name}${scale.suffix}.png`;
      const [pngWidth, pngHeight] = [width1x * scale.factor, image.shortSide * scale.factor];
      const png = await render(svg, theme, box, pngWidth, pngHeight);
      await writeFile(new URL(name, BRAND), png);
      console.log(`${name}: ${pngWidth}x${pngHeight}`);
    }
  }
}

{
  const svg = await readFile(new URL("wordmark.svg", DESIGN), "utf8");
  const { theme, height, padding, radius } = README_LOGO;
  const box = await trimmedBox(svg, theme, false);
  const width = Math.round((height * box.width) / box.height);
  const tile = `background:#fff;border-radius:${radius}px;padding:${padding.block}px ${padding.inline}px`;
  const png = await render(svg, theme, box, width, height, tile);
  await writeFile(README_LOGO.file, png);
  console.log(`readme-logo.png: ${width + 2 * padding.inline}x${height + 2 * padding.block}`);
}

await browser.close();

/** The drawing's painted bounds in `svg`, in viewBox units, as {x, y, width,
 * height}; when `square`, centred on a square as wide as its longer side. */
async function trimmedBox(svg, theme, square) {
  const [x, y, width, height] = svg.match(/viewBox="([^"]+)"/)[1].split(/\s+/).map(Number);

  // 1. Find the drawing's edges, in viewBox units, from where it paints. The
  // measuring render has a margin round the viewBox, in case a stroke spills out.
  const margin = Math.max(width, height) * 0.05;
  const measuring = {
    x: x - margin,
    y: y - margin,
    width: width + 2 * margin,
    height: height + 2 * margin,
  };
  const measured = await render(
    svg,
    theme,
    measuring,
    measuring.width * MEASURE_SCALE,
    measuring.height * MEASURE_SCALE,
  );
  const edges = await paintedEdges(measured);
  let box = {
    x: measuring.x + edges.left / MEASURE_SCALE,
    y: measuring.y + edges.top / MEASURE_SCALE,
    width: (edges.right - edges.left) / MEASURE_SCALE,
    height: (edges.bottom - edges.top) / MEASURE_SCALE,
  };

  // 2. An icon is centred on a square as wide as its longer side. The caller
  // works the 1x size out once and the @2x doubles it, so the two match pixel
  // for pixel.
  if (square) {
    const side = Math.max(box.width, box.height);
    box = {
      x: box.x - (side - box.width) / 2,
      y: box.y - (side - box.height) / 2,
      width: side,
      height: side,
    };
  }
  return box;
}

/** A transparent PNG of `svg` drawn with `viewBox` ({x, y, width, height}), `width`
 * by `height` px, in `theme`. With `tile` (CSS for a box round the drawing, such
 * as a background and padding), the PNG is that box. */
async function render(svg, theme, viewBox, width, height, tile) {
  const sized = svg
    .replace(/viewBox="[^"]+"/, `viewBox="${viewBox.x} ${viewBox.y} ${viewBox.width} ${viewBox.height}"`)
    .replace(/ width="[^"]+"/, ` width="${width}"`)
    .replace(/ height="[^"]+"/, ` height="${height}"`)
    .replace(
      "<svg ",
      `<svg style="display:block;color-scheme:${theme.scheme};color:${theme.neutral}" `,
    );
  const content = tile ? `<div style="width:fit-content;${tile}">${sized}</div>` : sized;
  // A tile's box is larger than the drawing; the viewport only needs to hold it.
  const room = tile ? 2 : 1;
  await page.setViewportSize({ width: Math.ceil(width * room), height: Math.ceil(height * room) });
  await page.setContent(
    `<!DOCTYPE html><html><body style="margin:0;background:transparent">${content}</body></html>`,
  );
  return page.locator(tile ? "div" : "svg").screenshot({ omitBackground: true });
}

/** The bounds of the pixels `png` paints (alpha above 0), in px. */
async function paintedEdges(png) {
  return page.evaluate(async (base64) => {
    const picture = new Image();
    picture.src = `data:image/png;base64,${base64}`;
    await picture.decode();
    const canvas = new OffscreenCanvas(picture.width, picture.height);
    const context = canvas.getContext("2d");
    context.drawImage(picture, 0, 0);
    const { data, width, height } = context.getImageData(0, 0, picture.width, picture.height);
    let left = width, top = height, right = 0, bottom = 0;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (data[(y * width + x) * 4 + 3] > 0) {
          left = Math.min(left, x);
          right = Math.max(right, x + 1);
          top = Math.min(top, y);
          bottom = Math.max(bottom, y + 1);
        }
      }
    }
    return { left, top, right, bottom };
  }, png.toString("base64"));
}
