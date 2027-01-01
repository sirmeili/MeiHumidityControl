// What the card calls the reference: the reference sensor's friendly name with
// a trailing " humidity" removed. The helper reads 59% against a reference of 55%.

import { expect, test } from "@playwright/test";

import { cardConfig, helperHass, mountCard } from "./harness";

const gauge = cardConfig({ layout: "gauge" });
const graph = cardConfig({ layout: "graph" });

test.describe("gauge layout", () => {
  test("the note compares with the reference sensor's name, \" humidity\" removed", async ({
    page,
  }) => {
    const card = await mountCard(page, gauge, helperHass({ referenceFriendlyName: "Bedroom humidity" }));
    await expect(card.locator(".note")).toHaveText("+4 vs Bedroom");
  });

  test("the note uses the whole friendly name when it doesn't end in \" humidity\"", async ({
    page,
  }) => {
    const card = await mountCard(
      page,
      gauge,
      helperHass({ referenceFriendlyName: "Master Bedroom Climate" }),
    );
    await expect(card.locator(".note")).toHaveText("+4 vs Master Bedroom Climate");
  });

  test("the note uses the sensor's entity id when it has no friendly name", async ({ page }) => {
    const card = await mountCard(page, gauge, helperHass({ referenceFriendlyName: undefined }));
    await expect(card.locator(".note")).toHaveText("+4 vs bedroom");
  });

  test("the bar's screen-reader label names the reference", async ({ page }) => {
    const card = await mountCard(page, gauge, helperHass({ referenceFriendlyName: "Bedroom humidity" }));
    await expect(card.locator(".bar")).toHaveAttribute(
      "aria-label",
      "Humidity 59%, Bedroom 55%, clear at 58%",
    );
  });

  test("the legend calls the reference \"Ref\"", async ({ page }) => {
    const card = await mountCard(page, gauge, helperHass({ referenceFriendlyName: "Bedroom humidity" }));
    await expect(card.locator(".legend span").first()).toHaveText("Ref 55%");
  });

  test.describe("with no reference, during a run", () => {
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

    test("the note shows the run's peak", async ({ page }) => {
      const card = await mountCard(page, gauge, noReference());
      await expect(card.locator(".note")).toHaveText("peak 85%");
    });

    test("the legend shows the run's peak", async ({ page }) => {
      const card = await mountCard(page, gauge, noReference());
      await expect(card.locator(".legend span").first()).toHaveText("Peak 85%");
    });

    test("the bar's screen-reader label names the peak", async ({ page }) => {
      const card = await mountCard(page, gauge, noReference());
      await expect(card.locator(".bar")).toHaveAttribute(
        "aria-label",
        "Humidity 59%, peak 85%",
      );
    });
  });

  test("the paused note's tooltip lists the pause entities", async ({ page }) => {
    const card = await mountCard(
      page,
      gauge,
      helperHass({
        referenceFriendlyName: "Bedroom humidity",
        attributes: { reference_paused: true, reference_paused_by: ["Window fan", "Bedroom door"] },
      }),
    );
    const note = card.locator(".note");
    await expect(note).toHaveText("comparison paused");
    await expect(note).toHaveAttribute("title", "Reference paused by: Window fan, Bedroom door");
  });
});

test.describe("graph layout", () => {
  test("the key names the reference line with the sensor's name, \" humidity\" removed", async ({
    page,
  }) => {
    const card = await mountCard(page, graph, helperHass({ referenceFriendlyName: "Bedroom humidity" }));
    await expect(card.locator(".key-reference")).toHaveText("— Bedroom");
  });

  test("the subtitle compares with the reference sensor's name, \" humidity\" removed", async ({
    page,
  }) => {
    const card = await mountCard(page, graph, helperHass({ referenceFriendlyName: "Bedroom humidity" }));
    await expect(card.locator(".sub")).toHaveText("+4 vs Bedroom");
  });
});
