// The card's title: the helper device's name, as Home Assistant names it, in
// every layout.

import { expect, test } from "@playwright/test";

import { cardConfig, helperHass, mountCard } from "./harness";

const TITLE = { gauge: ".gauge .name", graph: ".graph .name", line: ".line .name" };

for (const [layout, title] of Object.entries(TITLE)) {
  test.describe(`${layout} layout`, () => {
    test("the title is the name the user gave the device", async ({ page }) => {
      const card = await mountCard(
        page,
        cardConfig({ layout }),
        helperHass({ deviceName: "Bath fan control", nameByUser: "Bathroom" }),
      );
      await expect(card.locator(title)).toHaveText("Bathroom");
    });

    test("the title is the device's own name when the user gave it none", async ({ page }) => {
      const card = await mountCard(
        page,
        cardConfig({ layout }),
        helperHass({ deviceName: "Bath fan control", nameByUser: null }),
      );
      await expect(card.locator(title)).toHaveText("Bath fan control");
    });

    test("the title is \"Humidity control\" when the device has no name", async ({ page }) => {
      const card = await mountCard(
        page,
        cardConfig({ layout }),
        helperHass({ deviceName: null, nameByUser: null }),
      );
      await expect(card.locator(title)).toHaveText("Humidity control");
    });
  });
}

test("the graph's screen-reader label names the device", async ({ page }) => {
  const card = await mountCard(
    page,
    cardConfig({ layout: "graph" }),
    helperHass({ nameByUser: "Bathroom", attributes: { humidity: 59 } }),
  );
  await expect(card.locator(".graph svg")).toHaveAttribute(
    "aria-label",
    "Bathroom humidity over the last hour, now 59 percent",
  );
});
