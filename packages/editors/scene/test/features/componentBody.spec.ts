// Import Node.js Dependencies
import {
  afterEach,
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type { SceneBindingJSON } from "@jolly-pixel/asset.scene/client";
import { LayerNames } from "@jolly-pixel/editor.host";
import type { Select } from "@jolly-pixel/ui";
import { render } from "lit";
import * as THREE from "three/webgpu";

// Import Internal Dependencies
import {
  renderComponentBody,
  type ComponentBodyContext
} from "../../src/features/inspector/componentBody.ts";
import { sceneAccess } from "../helpers/sceneAccess.ts";
import { createSceneComponents } from "../helpers/sceneComponents.ts";

function renderWater(
  banks: SceneBindingJSON | null
) {
  const changes: unknown[] = [];
  const shader = {
    uniforms: {
      banks: new THREE.Texture(),
      banksU: new THREE.Vector4(),
      banksV: new THREE.Vector4()
    }
  };
  const context = {
    access: sceneAccess(),
    actions: {
      changeComponentBindings: (id: string, bindings: unknown) => changes.push([id, bindings])
    },
    assets: {
      resolve: () => shader
    },
    assetSlots: {
      name: () => "Water"
    },
    components: createSceneComponents(),
    draft: {
      component: (entry: unknown) => entry
    },
    layerNames: {
      names: LayerNames.NONE
    },
    live: {
      components: () => [
        {
          id: "terrain",
          component: {
            actor: { name: "Island" },
            fieldOutputs: { footprint: "Footprint", slice: "Height slice" },
            fieldAt: () => null
          }
        },
        {
          id: "lamp",
          component: { actor: { name: "Lamp" } }
        }
      ].values()
    }
  };
  const container = document.createElement("div");
  document.body.append(container);
  render(renderComponentBody({
    id: "surface",
    type: "Mesh",
    data: {},
    assets: {
      shader: { id: "water", kind: "shader" }
    },
    bindings: { banks }
  }, "water", context as unknown as ComponentBodyContext), container);
  const select = container.querySelector<Select<string>>("jolly-select[label=\"banks source\"]");
  assert.ok(select);

  return {
    changes,
    select,
    pick: (value: string) => select.dispatchEvent(
      new CustomEvent("jolly-change", { detail: { value } })
    )
  };
}

describe("renderComponentBody bindings", () => {
  afterEach(() => {
    document.body.replaceChildren();
  });

  test("lists each output of the components that provide a field, and writes the pick", () => {
    const { changes, select, pick } = renderWater(null);

    assert.strictEqual(select.value, "");
    assert.deepEqual(select.options, [
      { value: "", label: "None" },
      { value: "terrain#footprint", label: "Island / Footprint" },
      { value: "terrain#slice", label: "Island / Height slice" }
    ]);

    pick("terrain#slice");
    pick("");
    assert.deepEqual(changes, [
      ["surface", { banks: { component: "terrain", output: "slice" } }],
      ["surface", { banks: null }]
    ]);
  });

  test("keeps showing a source that is gone", () => {
    const { select } = renderWater({ component: "reef", output: "slice" });

    assert.strictEqual(select.value, "reef#slice");
    assert.deepEqual(select.options.at(-1), {
      value: "reef#slice",
      label: "Missing source"
    });
  });
});
