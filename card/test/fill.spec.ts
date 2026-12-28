// The card fills the cell Home Assistant's sections view gives it: as many grid
// rows as the layout asks for, no taller and no shorter (#29).

import { expect, test, type Locator } from "@playwright/test";

import { cardConfig, helperHass, mountCardInGridCell } from "./harness";

async function height(locator: Locator) {
  return (await locator.boundingBox())!.height;
}

/** Each layout's rows, and the cell height HA gives them (56px a row, 8px gaps). */
const CELLS = { line: { rows: 1, height: 56 }, gauge: { rows: 3, height: 184 }, graph: { rows: 3, height: 184 } };

for (const [layout, cell] of Object.entries(CELLS)) {
  test(`the ${layout} card is exactly as tall as its ${cell.rows}-row cell`, async ({ page }) => {
    const card = await mountCardInGridCell(page, cardConfig({ layout }), helperHass(), cell.rows);
    expect(await height(card.locator("ha-card"))).toBe(cell.height);
  });
}

test("the line card's content fits inside its one row", async ({ page }) => {
  const card = await mountCardInGridCell(page, cardConfig({ layout: "line" }), helperHass(), 1);
  const cell = (await page.locator(".cell").boundingBox())!;
  const line = (await card.locator(".line").boundingBox())!;
  // Inside the card's 1px border, in a cell one row (56px) tall.
  expect(line.y).toBeGreaterThanOrEqual(cell.y + 1);
  expect(line.y + line.height).toBeLessThanOrEqual(cell.y + cell.height - 1);
});

/** What a card leaves at its bottom edge: 10px of padding and the 1px border. */
const BOTTOM_INSET = 11;

async function bottomGap(cell: Locator, last: Locator) {
  const c = (await cell.boundingBox())!;
  const l = (await last.boundingBox())!;
  return c.y + c.height - (l.y + l.height);
}

test("the gauge's controls sit at the bottom of its cell", async ({ page }) => {
  const hass = helperHass();
  // A Run button on the helper's device, so the idle gauge shows its control.
  const withRun = {
    ...hass,
    entities: {
      ...hass.entities,
      "button.bath_fan_run": {
        entity_id: "button.bath_fan_run",
        device_id: "helper_device",
        platform: "meihumiditycontrol",
        translation_key: "run",
      },
    },
  };
  const card = await mountCardInGridCell(page, cardConfig({ layout: "gauge" }), withRun, 3);
  await expect(card.locator(".controls button")).toHaveText("Run");
  expect(await bottomGap(page.locator(".cell"), card.locator(".controls"))).toBeCloseTo(BOTTOM_INSET, 0);
});

test("the graph's chart grows so its legend sits at the bottom of its cell", async ({ page }) => {
  const card = await mountCardInGridCell(page, cardConfig({ layout: "graph" }), helperHass(), 3);
  const legend = card.locator("mei-humidity-control-graph .legend");
  await expect(legend).toBeVisible();
  expect(await bottomGap(page.locator(".cell"), legend)).toBeCloseTo(BOTTOM_INSET, 0);
});
