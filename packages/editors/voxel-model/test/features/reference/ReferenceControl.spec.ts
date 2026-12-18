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

  return {
    ...fixture,
    model: fixture.document,
    control,
    trigger(): HTMLElement {
      const trigger = control.renderRoot.querySelector<HTMLElement>(".trigger");
      assert.ok(trigger);

      return trigger;
    },
    action(
      name: string
    ): Button | null {
      return control.renderRoot.querySelector<Button>(`[data-action="${name}"]`);
    },
    async edit(
      field: string,
      type: "jolly-input" | "jolly-change",
      value: unknown
    ): Promise<void> {
      const element = control.renderRoot.querySelector(`[data-field="${field}"]`);
      assert.ok(element, field);
      element.dispatchEvent(new CustomEvent(type, { detail: { value } }));
      await control.updateComplete;
    },
    async settle(): Promise<void> {
      await setImmediate();
      await control.updateComplete;
    }
  };
}

afterEach(() => {
  document.body.replaceChildren();
});

describe("ReferenceControl", () => {
  test("offers only an asset or a file while the model has no image", async() => {
    const { control, trigger, action } = await mountControl();

    assert.ok(action("choose"));
    assert.ok(action("import"));
    assert.equal(action("remove"), null);
    assert.equal(control.renderRoot.querySelector("jolly-fields"), null);
    assert.equal(trigger().hasAttribute("data-active"), false);
  });

  test("marks the button while the image shows and removes it on demand", async() => {
    const { model, trigger, action, edit, settle } = await mountControl();

    action("choose")?.click();
    await settle();
    assert.equal(trigger().hasAttribute("data-active"), true);

    await edit("shown", "jolly-change", false);
    assert.equal(trigger().hasAttribute("data-active"), false);

    action("remove")?.click();
    await settle();
    assert.equal(model.tree.referenceImage, null);
    assert.equal(action("remove"), null);
  });

  test("previews a dragged value and saves the released one", async() => {
    const { model, images, action, edit, settle } = await mountControl();
    action("import")?.click();
    await settle();

    await edit("height", "jolly-input", 6);
    assert.equal(images.image?.height, 6);
    assert.equal(model.tree.referenceImage?.height, 100);

    await edit("height", "jolly-change", 7);
    assert.equal(model.tree.referenceImage?.height, 7);
  });

  test("offers only to remove an image the model has", async() => {
    const { action, settle } = await mountControl();

    action("choose")?.click();
    await settle();

    assert.ok(action("remove"));
    assert.equal(action("choose"), null);
    assert.equal(action("import"), null);
  });

  test("says why an import failed and when the asset is gone", async() => {
    const { control, assets, action, settle } = await mountControl();
    function problem(): string | null | undefined {
      return control.renderRoot.querySelector(".problem")?.textContent;
    }
    assets.failure = new Error("Too large");
    action("import")?.click();
    await settle();
    assert.equal(problem(), "Too large");

    action("choose")?.click();
    await settle();
    assets.delete("sheet");
    await settle();
    assert.equal(problem(), "The image no longer exists.");
  });

  test("disables what the role cannot do", async() => {
    const { access, assets, control, action, settle } = await mountControl();
    assets.creatable = false;
    access.grant("reference");
    await settle();
    assert.equal(action("choose")?.disabled, false);
    assert.equal(action("import")?.disabled, true);

    action("choose")?.click();
    await settle();
    access.grant();
    await settle();
    assert.equal(action("remove")?.disabled, true);
    assert.equal(control.renderRoot.querySelector("[data-field=\"height\"]")?.hasAttribute("readonly"), true);
  });
});
