// How the Gauge and Graph layouts show the run's stop target: the level at which
// the room counts as clear, which is not always where the fan turns off (#43).
// The history popup's is in history.spec.ts.

import { expect, test } from "@playwright/test";

import { cardConfig, helperHass, mountCard, mountCardInGridCell } from "./harness";

/** A shower run, 5 minutes in, at 84%. */
const showerRun = (stop_target: number | null, attributes: Record<string, unknown> = {}) =>
  helperHass({
    status: "shower",
    referenceFriendlyName: "Bedroom humidity",
    attributes: {
      humidity: 84,
      peak_humidity: 86,
      reference_humidity: 58,
      started_at: new Date(Date.now() - 5 * 60 * 1000).toISOString(),
      stop_target,
      ...attributes,
    },
  });

/** Any wording for a stop target. */
const STOP_WORDS = /clear at|stop at|off at/i;

test.describe("gauge layout", () => {
  const gauge = cardConfig({ layout: "gauge" });

  test("says the room is clear at the stop target", async ({ page }) => {
    const card = await mountCard(page, gauge, showerRun(63));
    await expect(card.locator(".legend")).toContainText("Clear at 63%");
    await expect(card.locator(".tick.stop")).toHaveCount(1);
    await expect(card.locator(".bar")).toHaveAttribute(
      "aria-label",
      "Humidity 84%, Bedroom 58%, clear at 63%",
    );
  });

  test("the legend fits without being cut", async ({ page }) => {
    // The widest a target can be, on a card about as narrow as half a phone's
    // width (the default 6 of 12 columns).
    const card = await mountCardInGridCell(page, gauge, showerRun(100), 3, 160);
    const labels = card.locator(".legend span");
    await expect(labels.last()).toHaveText("Clear at 100%");
    for (const label of await labels.all()) {
      expect(await label.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
    }
  });

  test("shows nothing about a stop target without one", async ({ page }) => {
    const card = await mountCard(
      page,
      gauge,
      showerRun(null, { reference_paused: true, reference_paused_by: ["Window fan"] }),
    );
    await expect(card.locator(".legend")).toHaveText("Ref 58%");
    await expect(card.locator(".tick.stop")).toHaveCount(0);
    await expect(card.locator(".bar")).toHaveAttribute("aria-label", "Humidity 84%, Bedroom 58%");
  });
});

test.describe("graph layout", () => {
  const graph = cardConfig({ layout: "graph" });

  test("says the room is clear at the stop target", async ({ page }) => {
    const card = await mountCard(page, graph, showerRun(63));
    await expect(card.locator(".key-stop")).toHaveText("- - clear at 63%");
    await expect(card.locator("svg line.stop")).toHaveCount(1);
  });

  test("shows nothing about a stop target without one", async ({ page }) => {
    const card = await mountCard(page, graph, showerRun(null));
    await expect(card.locator("svg rect.run")).toHaveCount(1);
    await expect(card.locator("svg line.stop")).toHaveCount(0);
    await expect(card.locator(".key-stop")).toHaveCount(0);
    await expect(card.locator(".graph")).not.toContainText(STOP_WORDS);
    await expect(card.locator("svg")).not.toHaveAttribute("aria-label", STOP_WORDS);
  });
});
