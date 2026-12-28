// The card's visual editor, through a stand-in ha-form.

import { expect, test } from "@playwright/test";

import { cardConfig, helperHass, mountEditor } from "./harness";

test("the editor asks for the device, the card's name, the reference name, then the layout", async ({ page }) => {
  const form = await mountEditor(page, cardConfig({ layout: "gauge" }), helperHass());
  const fields = await form.evaluate((el: any) =>
    el.schema.map((s: { name: string }) => [s.name, el.computeLabel(s)]),
  );
  expect(fields).toEqual([
    ["device", "Humidity control device"],
    ["name", "Name"],
    ["reference_name", "Reference name"],
    ["layout", "Layout"],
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
