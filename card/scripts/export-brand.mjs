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
// logos landscape, shortest side 128 to 256 px (and 256 to 512 px at @2x).
const IMAGES = [
  { name: "icon.png", source: "mark.svg", square: true, height: 256 },
  { name: "icon@2x.png", source: "mark.svg", square: true, height: 512 },
  { name: "logo.png", source: "wordmark.svg", square: false, height: 128 },
  { name: "logo@2x.png", source: "wordmark.svg", square: false, height: 256 },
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
    const viewBox = svg.match(/viewBox="([^"]+)"/)[1].split(/\s+/).map(Number);

    // 1. Find the drawing's edges, in viewBox units, from where it paints. The
    // measuring render has a margin round the viewBox, in case a stroke spills out.
    const margin = Math.max(viewBox[2], viewBox[3]) * 0.05;
    const [vx, vy, vw, vh] = [
      viewBox[0] - margin,
      viewBox[1] - margin,
      viewBox[2] + 2 * margin,
      viewBox[3] + 2 * margin,
    ];
    const measured = await render(svg, theme, [vx, vy, vw, vh], vw * MEASURE_SCALE, vh * MEASURE_SCALE);
    const edges = await paintedEdges(measured);
    let box = [
      vx + edges.left / MEASURE_SCALE,
      vy + edges.top / MEASURE_SCALE,
      (edges.right - edges.left) / MEASURE_SCALE,
      (edges.bottom - edges.top) / MEASURE_SCALE,
    ];

    // 2. Render the trimmed drawing at the export size; an icon is centred on a
    // square as wide as its longer side.
    if (image.square) {
      const side = Math.max(box[2], box[3]);
      box = [box[0] - (side - box[2]) / 2, box[1] - (side - box[3]) / 2, side, side];
    }
    const width = image.square ? image.height : Math.round((image.height * box[2]) / box[3]);
    const png = await render(svg, theme, box, width, image.height);
    await writeFile(new URL(theme.prefix + image.name, BRAND), png);
    console.log(`${theme.prefix + image.name}: ${width}x${image.height}`);
  }
}

await browser.close();

/** A transparent PNG of `svg` drawn with `viewBox`, `width` by `height` px, in `theme`. */
async function render(svg, theme, viewBox, width, height) {
  const sized = svg
    .replace(/viewBox="[^"]+"/, `viewBox="${viewBox.join(" ")}"`)
    .replace(/ width="[^"]+"/, ` width="${width}"`)
    .replace(/ height="[^"]+"/, ` height="${height}"`)
    .replace(
      "<svg ",
      `<svg preserveAspectRatio="xMidYMid meet" style="display:block;color-scheme:${theme.scheme};color:${theme.neutral}" `,
    );
  await page.setViewportSize({ width: Math.ceil(width), height: Math.ceil(height) });
  await page.setContent(
    `<!DOCTYPE html><html><body style="margin:0;background:transparent">${sized}</body></html>`,
  );
  return page.locator("svg").screenshot({ omitBackground: true, animations: "disabled" });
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
