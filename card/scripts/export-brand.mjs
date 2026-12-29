// Exports the integration's brand images (custom_components/meihumiditycontrol/brand/)
// from the logo's SVG sources in docs/design/: the icons from mark.svg, the logos
// from wordmark.svg, light and dark. Run with `npm run brand`.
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

    // 2. Render the trimmed drawing at the export size; an icon is centred on a
    // square as wide as its longer side. The 1x size is worked out once and the
    // @2x doubles it, so the two match pixel for pixel.
    if (image.square) {
      const side = Math.max(box.width, box.height);
      box = {
        x: box.x - (side - box.width) / 2,
        y: box.y - (side - box.height) / 2,
        width: side,
        height: side,
      };
    }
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

await browser.close();

/** A transparent PNG of `svg` drawn with `viewBox` ({x, y, width, height}), `width`
 * by `height` px, in `theme`. */
async function render(svg, theme, viewBox, width, height) {
  const sized = svg
    .replace(/viewBox="[^"]+"/, `viewBox="${viewBox.x} ${viewBox.y} ${viewBox.width} ${viewBox.height}"`)
    .replace(/ width="[^"]+"/, ` width="${width}"`)
    .replace(/ height="[^"]+"/, ` height="${height}"`)
    .replace(
      "<svg ",
      `<svg style="display:block;color-scheme:${theme.scheme};color:${theme.neutral}" `,
    );
  await page.setViewportSize({ width: Math.ceil(width), height: Math.ceil(height) });
  await page.setContent(
    `<!DOCTYPE html><html><body style="margin:0;background:transparent">${sized}</body></html>`,
  );
  return page.locator("svg").screenshot({ omitBackground: true });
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
