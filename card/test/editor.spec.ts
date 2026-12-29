// The card's visual editor, through a stand-in ha-form.

import { expect, test } from "@playwright/test";

import { cardConfig, helperHass, mountEditor } from "./harness";

test("the editor asks for the device, the card's name, the reference name, the layout, then what tap, hold and double tap do", async ({ page }) => {
  const form = await mountEditor(page, cardConfig({ layout: "gauge" }), helperHass());
  const fields = await form.evaluate((el: any) =>
    el.schema.map((s: { name: string }) => [s.name, el.computeLabel(s)]),
  );
  expect(fields).toEqual([
    ["device", "Humidity control device"],
    ["name", "Name"],
    ["reference_name", "Reference name"],
    ["layout", "Layout"],
    ["tap_action_type", "Tap"],
    ["hold_action_type", "Hold"],
    ["hold_action", "Hold action"],
    ["double_tap_action_type", "Double tap"],
    ["double_tap_action", "Double tap action"],
  ]);
});

test("changing a value in the editor sends the new config", async ({ page }) => {
  const form = await mountEditor(page, cardConfig({ layout: "gauge" }), helperHass());
  const config = await form.evaluate((el: any) => {
    const sent = new Promise((resolve) =>
      el.getRootNode().host.addEventListener("config-changed", (e: CustomEvent) =>
        resolve(e.detail.config),
      ),
    );
    el.dispatchEvent(
      new CustomEvent("value-changed", { detail: { value: { ...el.data, layout: "graph" } } }),
    );
    return sent;
  });
  expect(config).toEqual(cardConfig({ layout: "graph" }));
});

test("the editor's name field is optional", async ({ page }) => {
  const form = await mountEditor(page, cardConfig({ layout: "gauge" }), helperHass());
  const name = await form.evaluate((el: any) =>
    el.schema.find((s: { name: string }) => s.name === "name"),
  );
  expect(name).toMatchObject({ selector: { text: {} } });
  expect(name.required).toBeFalsy();
});

test("entering a name in the editor sends it in the config", async ({ page }) => {
  const form = await mountEditor(page, cardConfig({ layout: "gauge" }), helperHass());
  const config = await form.evaluate((el: any) => {
    const sent = new Promise((resolve) =>
      el.getRootNode().host.addEventListener("config-changed", (e: CustomEvent) =>
        resolve(e.detail.config),
      ),
    );
    el.dispatchEvent(
      new CustomEvent("value-changed", { detail: { value: { ...el.data, name: "Bath" } } }),
    );
    return sent;
  });
  expect(config).toEqual(cardConfig({ layout: "gauge", name: "Bath" }));
});

test("the editor's reference name field is optional", async ({ page }) => {
  const form = await mountEditor(page, cardConfig({ layout: "gauge" }), helperHass());
  const field = await form.evaluate((el: any) =>
    el.schema.find((s: { name: string }) => s.name === "reference_name"),
  );
  expect(field).toMatchObject({ selector: { text: {} } });
  expect(field.required).toBeFalsy();
});

test("entering a reference name in the editor sends it in the config", async ({ page }) => {
  const form = await mountEditor(page, cardConfig({ layout: "gauge" }), helperHass());
  const config = await form.evaluate((el: any) => {
    const sent = new Promise((resolve) =>
      el.getRootNode().host.addEventListener("config-changed", (e: CustomEvent) =>
        resolve(e.detail.config),
      ),
    );
    el.dispatchEvent(
      new CustomEvent("value-changed", {
        detail: { value: { ...el.data, reference_name: "Bed" } },
      }),
    );
    return sent;
  });
  expect(config).toEqual(cardConfig({ layout: "gauge", reference_name: "Bed" }));
});

/** Sends `change` (on top of the form's data) from the stand-in form and
 * returns the config the editor sends. */
async function change(form: import("@playwright/test").Locator, change: Record<string, unknown>) {
  return form.evaluate((el: any, change) => {
    const sent = new Promise((resolve) =>
      el.getRootNode().host.addEventListener("config-changed", (e: CustomEvent) =>
        resolve(e.detail.config),
      ),
    );
    el.dispatchEvent(new CustomEvent("value-changed", { detail: { value: { ...el.data, ...change } } }));
    return sent;
  }, change);
}

for (const gesture of ["tap", "hold", "double_tap"]) {
  test(`the editor offers History for ${gesture}`, async ({ page }) => {
    const form = await mountEditor(page, cardConfig({ layout: "gauge" }), helperHass());
    const field = await form.evaluate(
      (el: any, name) => el.schema.find((s: { name: string }) => s.name === name),
      `${gesture}_action_type`,
    );
    expect(field.selector.select.options).toEqual([
      { value: "history", label: "History" },
      { value: "home_assistant", label: "Home Assistant action" },
    ]);
  });
}

test("the editor shows the defaults: tap History, hold more-info, double tap none", async ({ page }) => {
  const form = await mountEditor(page, cardConfig({ layout: "gauge" }), helperHass());
  const data = await form.evaluate((el: any) => el.data);
  expect(data).toMatchObject({
    tap_action_type: "history",
    hold_action_type: "home_assistant",
    hold_action: { action: "more-info" },
    double_tap_action_type: "home_assistant",
    double_tap_action: { action: "none" },
  });
});

test("the Home Assistant action picker offers Home Assistant's standard actions", async ({ page }) => {
  const form = await mountEditor(page, cardConfig({ layout: "gauge" }), helperHass());
  const field = await form.evaluate((el: any) =>
    el.schema.find((s: { name: string }) => s.name === "hold_action"),
  );
  expect(field.selector).toEqual({ ui_action: { default_action: "more-info" } });
});

test("choosing History for hold sends it in the config", async ({ page }) => {
  const form = await mountEditor(page, cardConfig({ layout: "gauge" }), helperHass());
  expect(await change(form, { hold_action_type: "history" })).toEqual(
    cardConfig({ layout: "gauge", hold_action: { action: "history" } }),
  );
});

test("choosing a Home Assistant action for tap sends more-info and shows its picker", async ({ page }) => {
  const form = await mountEditor(page, cardConfig({ layout: "gauge" }), helperHass());
  expect(await change(form, { tap_action_type: "home_assistant" })).toEqual(
    cardConfig({ layout: "gauge", tap_action: { action: "more-info" } }),
  );
  const names = await form.evaluate((el: any) => el.schema.map((s: { name: string }) => s.name));
  expect(names).toContain("tap_action");
});

test("picking an action in the hold picker sends it in the config", async ({ page }) => {
  const form = await mountEditor(page, cardConfig({ layout: "gauge" }), helperHass());
  const navigate = { action: "navigate", navigation_path: "/lovelace/0" };
  expect(await change(form, { hold_action: navigate })).toEqual(
    cardConfig({ layout: "gauge", hold_action: navigate }),
  );
});

test("an action set to History shows History and no picker", async ({ page }) => {
  const form = await mountEditor(
    page,
    cardConfig({ layout: "gauge", double_tap_action: { action: "history" } }),
    helperHass(),
  );
  const data = await form.evaluate((el: any) => el.data);
  const names = await form.evaluate((el: any) => el.schema.map((s: { name: string }) => s.name));
  expect(data.double_tap_action_type).toBe("history");
  expect(names).not.toContain("double_tap_action");
});
