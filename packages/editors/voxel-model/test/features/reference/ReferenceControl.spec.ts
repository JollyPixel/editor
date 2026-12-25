// Import Node.js Dependencies
import {
  afterEach,
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";

// Import Third-party Dependencies
import type { Button } from "@jolly-pixel/ui";

// Import Internal Dependencies
import "#src/features/reference/ReferenceControl.ts";
import { createReferenceFixture } from "../../fixtures/reference.ts";

async function mountControl() {
  const fixture = createReferenceFixture();
  const control = document.createElement("jolly-model-editor-reference-control");
  control.images = fixture.images;
  document.body.append(control);
  await control.updateComplete;
  const { renderRoot } = control;

  async function settle(): Promise<void> {
    await setImmediate();
    await control.updateComplete;
  }

  return {
    ...fixture,
    model: fixture.document,
    renderRoot,
    settle,
    shown: () => renderRoot.querySelector(".trigger")?.hasAttribute("data-active"),
    actions: () => Array.from(
      renderRoot.querySelectorAll<Button>("[data-action]"),
      ({ dataset, disabled }) => [dataset.action, disabled]
    ),
    async click(
      name: string
    ): Promise<void> {
      const button = renderRoot.querySelector<Button>(`[data-action="${name}"]`);
      assert.ok(button, name);
      button.click();
      await settle();
    },
    async edit(
      field: string,
      type: "jolly-input" | "jolly-change",
      value: unknown
    ): Promise<void> {
      const element = renderRoot.querySelector(`[data-field="${field}"]`);
      assert.ok(element, field);
      element.dispatchEvent(new CustomEvent(type, { detail: { value } }));
      await settle();
    }
  };
}

afterEach(() => {
  document.body.replaceChildren();
});

describe("ReferenceControl", () => {
  test("offers an asset or a file without an image, and only to remove the one it has", async() => {
    const { model, renderRoot, shown, actions, click, edit } = await mountControl();
    const sources = [["choose", false], ["import", false]];
    assert.deepEqual([actions(), shown()], [sources, false]);
    assert.equal(renderRoot.querySelector("jolly-fields"), null);

    await click("choose");
    assert.deepEqual([actions(), shown()], [[["remove", false]], true]);
    await edit("shown", "jolly-change", false);
    assert.equal(shown(), false);

    await click("remove");
    assert.equal(model.tree.referenceImage, null);
    assert.deepEqual(actions(), sources);
  });

  test("previews a dragged value and saves the released one", async() => {
    const { model, images, click, edit } = await mountControl();
    await click("import");

    for (const [field, dragged, released] of [["height", 6, 7], ["opacity", 0.2, 0.3]] as const) {
      const stored = model.tree.referenceImage?.[field];
      await edit(field, "jolly-input", dragged);
      assert.equal(images.image?.[field], dragged);
      assert.equal(model.tree.referenceImage?.[field], stored);
      await edit(field, "jolly-change", released);
      assert.equal(model.tree.referenceImage?.[field], released);
    }
  });

  test("says why an import failed and when the asset is gone", async() => {
    const { renderRoot, assets, click, settle } = await mountControl();
    function problem() {
      return renderRoot.querySelector(".problem")?.textContent ?? null;
    }

    assets.failure = new Error("Too large");
    await click("import");
    assert.equal(problem(), "Too large");

    await click("choose");
    assert.equal(problem(), null);
    assets.delete("sheet");
    await settle();
    assert.equal(problem(), "The image no longer exists.");
  });

  test("disables what the role cannot do", async() => {
    const { access, assets, renderRoot, actions, click, settle } = await mountControl();
    assets.creatable = false;
    access.grant("reference");
    await settle();
    assert.deepEqual(actions(), [["choose", false], ["import", true]]);

    await click("choose");
    access.grant();
    await settle();
    assert.deepEqual(actions(), [["remove", true]]);
    for (const field of renderRoot.querySelectorAll<HTMLElement>("[data-field]")) {
      assert.equal(field.hasAttribute("readonly"), true, String(field.dataset.field));
    }
  });
});
