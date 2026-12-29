// What tap, hold and double tap do on the card, on every layout: History, or a
// Home Assistant action sent with the card's config.

import { expect, test } from "@playwright/test";

import { cardConfig, helperHass, hold, mountCard, recordSent, sent } from "./harness";

const STATUS_ID = "sensor.bath_fan_status";

for (const layout of ["line", "gauge", "graph"]) {
  test.describe(`${layout} layout`, () => {
    test("by default, tapping the card opens History", async ({ page }) => {
      const card = await mountCard(page, cardConfig({ layout }), helperHass());
      await recordSent(page);
      await card.locator("ha-card").click();
      // History opens the Status sensor's details until the history popup exists.
      await expect.poll(() => sent(page)).toEqual([
        { event: "hass-more-info", detail: { entityId: STATUS_ID } },
      ]);
    });

    test("by default, double tapping the card does nothing of its own", async ({ page }) => {
      const card = await mountCard(page, cardConfig({ layout }), helperHass());
      await recordSent(page);
      await card.locator("ha-card").dblclick();
      await page.waitForTimeout(400);
      // Each tap of the two is a tap.
      expect(await sent(page)).toEqual([
        { event: "hass-more-info", detail: { entityId: STATUS_ID } },
        { event: "hass-more-info", detail: { entityId: STATUS_ID } },
      ]);
    });

    test("by default, holding the card opens the Status sensor's details", async ({ page }) => {
      const card = await mountCard(page, cardConfig({ layout }), helperHass());
      await recordSent(page);
      await hold(page, card.locator("ha-card"));
      await page.waitForTimeout(400);
      expect(await sent(page)).toEqual([
        {
          event: "hass-action",
          detail: {
            action: "hold",
            config: expect.objectContaining({
              entity: STATUS_ID,
              hold_action: { action: "more-info" },
            }),
          },
        },
      ]);
    });
  });
}

const NAVIGATE = { action: "navigate", navigation_path: "/lovelace/bathroom" };

test("a tap set to a Home Assistant action sends it with the card's config", async ({ page }) => {
  const config = cardConfig({ layout: "line", tap_action: NAVIGATE });
  const card = await mountCard(page, config, helperHass());
  await recordSent(page);
  await card.locator("ha-card").click();
  await expect.poll(() => sent(page)).toEqual([
    {
      event: "hass-action",
      detail: {
        action: "tap",
        config: {
          ...config,
          entity: STATUS_ID,
          tap_action: NAVIGATE,
          hold_action: { action: "more-info" },
          double_tap_action: { action: "none" },
        },
      },
    },
  ]);
});

test("a tap set to none does nothing", async ({ page }) => {
  const card = await mountCard(
    page,
    cardConfig({ layout: "line", tap_action: { action: "none" } }),
    helperHass(),
  );
  await recordSent(page);
  await card.locator("ha-card").click();
  await page.waitForTimeout(400);
  expect(await sent(page)).toEqual([]);
});

test("a hold set to History opens History", async ({ page }) => {
  const card = await mountCard(
    page,
    cardConfig({ layout: "line", hold_action: { action: "history" } }),
    helperHass(),
  );
  await recordSent(page);
  await hold(page, card.locator("ha-card"));
  await page.waitForTimeout(400);
  expect(await sent(page)).toEqual([{ event: "hass-more-info", detail: { entityId: STATUS_ID } }]);
});

test("a hold set to a Home Assistant action sends it as a hold", async ({ page }) => {
  const card = await mountCard(
    page,
    cardConfig({ layout: "line", hold_action: { action: "assist" } }),
    helperHass(),
  );
  await recordSent(page);
  await hold(page, card.locator("ha-card"));
  await page.waitForTimeout(400);
  expect(await sent(page)).toEqual([
    {
      event: "hass-action",
      detail: {
        action: "hold",
        config: expect.objectContaining({ hold_action: { action: "assist" } }),
      },
    },
  ]);
});

test("a double tap set to an action sends it, and not a tap", async ({ page }) => {
  const card = await mountCard(
    page,
    cardConfig({ layout: "line", double_tap_action: { action: "toggle" } }),
    helperHass(),
  );
  await recordSent(page);
  await card.locator("ha-card").dblclick();
  await page.waitForTimeout(400);
  expect(await sent(page)).toEqual([
    {
      event: "hass-action",
      detail: {
        action: "double_tap",
        config: expect.objectContaining({ double_tap_action: { action: "toggle" } }),
      },
    },
  ]);
});

test("a double tap set to History opens History", async ({ page }) => {
  const card = await mountCard(
    page,
    cardConfig({
      layout: "line",
      tap_action: { action: "none" },
      double_tap_action: { action: "history" },
    }),
    helperHass(),
  );
  await recordSent(page);
  await card.locator("ha-card").dblclick();
  await page.waitForTimeout(400);
  expect(await sent(page)).toEqual([{ event: "hass-more-info", detail: { entityId: STATUS_ID } }]);
});

test("with a double tap set, a single tap is still a tap", async ({ page }) => {
  const card = await mountCard(
    page,
    cardConfig({ layout: "line", double_tap_action: { action: "toggle" } }),
    helperHass(),
  );
  await recordSent(page);
  await card.locator("ha-card").click();
  await expect.poll(() => sent(page)).toEqual([
    { event: "hass-more-info", detail: { entityId: STATUS_ID } },
  ]);
});

for (const [status, button, entity] of [
  ["idle", "Run", "button.bath_fan_run"],
  ["shower", "Stop", "button.bath_fan_stop"],
  ["shower", "+15 min", "button.bath_fan_extend"],
]) {
  test(`pressing the Gauge layout's ${button} button only presses it`, async ({ page }) => {
    const card = await mountCard(
      page,
      cardConfig({ layout: "gauge" }),
      helperHass({ status, buttons: true, attributes: { started_at: new Date().toISOString() } }),
    );
    await recordSent(page);
    await card.getByRole("button", { name: button }).click();
    await page.waitForTimeout(400);
    expect(await sent(page)).toEqual([
      { service: "button.press", data: { entity_id: entity } },
    ]);
  });
}

test("holding a Gauge layout button doesn't hold the card", async ({ page }) => {
  const card = await mountCard(
    page,
    cardConfig({ layout: "gauge" }),
    helperHass({ status: "idle", buttons: true }),
  );
  await recordSent(page);
  await hold(page, card.getByRole("button", { name: "Run" }));
  await page.waitForTimeout(400);
  expect(await sent(page)).toEqual([
    { service: "button.press", data: { entity_id: "button.bath_fan_run" } },
  ]);
});
