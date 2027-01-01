// The card's `reference_name` setting: what the card calls the reference, in
// place of the reference sensor's name. The helper reads 59% against 55%.

import { expect, test } from "@playwright/test";

import { cardConfig, helperHass, mountCard } from "./harness";

const LONG_NAME = { referenceFriendlyName: "Master Bedroom Climate" };

test("the gauge note compares with the reference name when one is set", async ({ page }) => {
  const card = await mountCard(
    page,
    cardConfig({ layout: "gauge", reference_name: "Bed" }),
    helperHass(LONG_NAME),
  );
  await expect(card.locator(".note")).toHaveText("+4 vs Bed");
});

test("the gauge bar's screen-reader label uses the reference name", async ({ page }) => {
  const card = await mountCard(
    page,
    cardConfig({ layout: "gauge", reference_name: "Bed" }),
    helperHass(LONG_NAME),
  );
  await expect(card.locator(".bar")).toHaveAttribute(
    "aria-label",
    "Humidity 59%, Bed 55%, clear at 58%",
  );
});

test("the graph key names the reference line with the reference name", async ({ page }) => {
  const card = await mountCard(
    page,
    cardConfig({ layout: "graph", reference_name: "Bed" }),
    helperHass(LONG_NAME),
  );
  await expect(card.locator(".key-reference")).toHaveText("— Bed");
});

test("the graph subtitle compares with the reference name", async ({ page }) => {
  const card = await mountCard(
    page,
    cardConfig({ layout: "graph", reference_name: "Bed" }),
    helperHass(LONG_NAME),
  );
  await expect(card.locator(".sub")).toHaveText("+4 vs Bed");
});

test("spaces around the reference name are trimmed", async ({ page }) => {
  const card = await mountCard(
    page,
    cardConfig({ layout: "graph", reference_name: "  Bed  " }),
    helperHass(LONG_NAME),
  );
  // toHaveText would ignore the spaces; the exact text must be trimmed.
  expect(await card.locator(".key-reference").textContent()).toBe("— Bed");
});

for (const [why, reference_name] of [
  ["empty", ""],
  ["only spaces", "   "],
] as const) {
  test(`a reference name that is ${why} leaves the sensor's name`, async ({ page }) => {
    const card = await mountCard(
      page,
      cardConfig({ layout: "gauge", reference_name }),
      helperHass({ referenceFriendlyName: "Bedroom humidity" }),
    );
    await expect(card.locator(".note")).toHaveText("+4 vs Bedroom");
  });
}

test("the gauge legend still calls the reference \"Ref\" with a reference name set", async ({
  page,
}) => {
  const card = await mountCard(
    page,
    cardConfig({ layout: "gauge", reference_name: "Bed" }),
    helperHass(LONG_NAME),
  );
  await expect(card.locator(".legend span").first()).toHaveText("Ref 55%");
});

test.describe("with no reference sensor, during a run", () => {
  const noReference = () =>
    helperHass({
      status: "shower",
      attributes: {
        reference_sensor: null,
        reference_humidity: null,
        stop_target: null,
        peak_humidity: 85,
        started_at: new Date(Date.now() - 5 * 60 * 1000).toISOString(),
      },
    });

  test("the gauge shows the peak and no reference name", async ({ page }) => {
    const card = await mountCard(page, cardConfig({ layout: "gauge", reference_name: "Bed" }), noReference());
    await expect(card.locator(".note")).toHaveText("peak 85%");
    await expect(card.locator(".bar")).toHaveAttribute(
      "aria-label",
      "Humidity 59%, peak 85%",
    );
  });

  test("the graph key shows no reference line", async ({ page }) => {
    const card = await mountCard(page, cardConfig({ layout: "graph", reference_name: "Bed" }), noReference());
    await expect(card.locator(".graph .legend")).toBeAttached();
    await expect(card.locator(".key-reference")).toHaveCount(0);
  });

});

test("with no reference sensor, the graph subtitle doesn't use the reference name", async ({ page }) => {
  // Idle, with a reference reading left over: only the missing sensor keeps the
  // subtitle from comparing.
  const card = await mountCard(
    page,
    cardConfig({ layout: "graph", reference_name: "Bed" }),
    helperHass({ attributes: { reference_sensor: null } }),
  );
  await expect(card.locator(".sub")).toBeAttached();
  await expect(card.locator(".sub")).not.toContainText("Bed");
});

test("while the reference is paused, the note and its tooltip don't use the reference name", async ({
  page,
}) => {
  const card = await mountCard(
    page,
    cardConfig({ layout: "gauge", reference_name: "Bed" }),
    helperHass({
      ...LONG_NAME,
      attributes: { reference_paused: true, reference_paused_by: ["Window fan", "Bedroom door"] },
    }),
  );
  const note = card.locator(".note");
  await expect(note).toHaveText("comparison paused");
  await expect(note).toHaveAttribute("title", "Reference paused by: Window fan, Bedroom door");
});
