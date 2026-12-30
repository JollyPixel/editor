// Import Node.js Dependencies
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type { SceneComponentJSON } from "@jolly-pixel/asset.scene/client";
import { LayerNames } from "@jolly-pixel/editor.host";
import { render } from "lit";

// Import Internal Dependencies
import {
  renderComponentBody,
  type ComponentBodyContext
} from "#src/features/inspector/componentBody.ts";
import { TestSceneAccess } from "./sceneAccess.ts";
import { createSceneComponents } from "./sceneComponents.ts";

export function renderBody(
  entry: SceneComponentJSON,
  context: object = {}
) {
  const container = document.createElement("div");
  document.body.append(container);
  render(renderComponentBody(entry, "actor", {
    access: new TestSceneAccess(),
    assets: { resolve: () => null },
    assetSlots: { name: () => "Water" },
    components: createSceneComponents(),
    draft: { component: (stored: unknown) => stored },
    layerNames: { names: LayerNames.NONE },
    ...context
  } as unknown as ComponentBodyContext), container);

  return {
    query: <TElement extends Element>(selector: string) => container.querySelector<TElement>(selector),
    change(
      selector: string,
      value: unknown
    ): void {
      const field = container.querySelector(selector);
      assert.ok(field);
      field.dispatchEvent(new CustomEvent("jolly-change", { detail: { value } }));
    }
  };
}
