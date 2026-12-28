// The card's `name` setting: a title of the user's own, in place of the
// device's name.

import { expect, test } from "@playwright/test";

import { cardConfig, helperHass, mountCard } from "./harness";

const TITLE = { gauge: ".gauge .name", graph: ".graph .name", line: ".line .name" };

for (const [layout, title] of Object.entries(TITLE)) {
  test(`the ${layout} layout's title is the card's name when one is set`, async ({ page }) => {
    const card = await mountCard(
      page,
      cardConfig({ layout, name: "Bath" }),
      helperHass({ nameByUser: "Bathroom" }),
    );
    await expect(card.locator(title)).toHaveText("Bath");
  });
}

test("spaces around the card's name are trimmed", async ({ page }) => {
  const card = await mountCard(
    page,
    cardConfig({ layout: "gauge", name: "  Bath  " }),
    helperHass({ nameByUser: "Bathroom" }),
  );
  // toHaveText would ignore the spaces; the exact text must be trimmed.
  expect(await card.locator(".gauge .name").textContent()).toBe("Bath");
});

for (const [why, name] of [
  ["empty", ""],
  ["only spaces", "   "],
] as const) {
  test(`a card name that is ${why} leaves the device's name as the title`, async ({ page }) => {
    const card = await mountCard(
      page,
      cardConfig({ layout: "gauge", name }),
      helperHass({ nameByUser: "Bathroom" }),
    );
    await expect(card.locator(".gauge .name")).toHaveText("Bathroom");
  });
}

test("the graph's screen-reader label uses the card's name", async ({ page }) => {
  const card = await mountCard(
    page,
    cardConfig({ layout: "graph", name: "Bath" }),
    helperHass({ nameByUser: "Bathroom", attributes: { humidity: 59 } }),
  );
  await expect(card.locator(".graph svg")).toHaveAttribute(
    "aria-label",
    "Bath humidity over the last hour, now 59 percent",
  );
});

test("two cards for the same helper each show their own name", async ({ page }) => {
  const hass = helperHass();
  await mountCard(page, cardConfig({ layout: "line", name: "Bath" }), hass);
  await page.evaluate(
    ({ config, hass }) => {
      const second = document.createElement("mei-humidity-control-card") as any;
      second.id = "second";
      second.setConfig(config);
      second.hass = { ...hass, callService: async () => undefined, callWS: async () => ({}) };
      document.body.append(second);
    },
    { config: cardConfig({ layout: "line", name: "Shower room" }), hass },
  );
  const cards = page.locator("mei-humidity-control-card");
  await expect(cards.nth(0).locator(".line .name")).toHaveText("Bath");
  await expect(cards.nth(1).locator(".line .name")).toHaveText("Shower room");
});
