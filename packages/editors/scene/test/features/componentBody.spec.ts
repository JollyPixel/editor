// Import Node.js Dependencies
import {
  afterEach,
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type {
  ComponentChange,
  SceneBindingJSON
} from "@jolly-pixel/asset.scene/client";
import { LayerNames } from "@jolly-pixel/editor.host";
import { FormRows } from "@jolly-pixel/editor.host/scene";
import type {
  NumberField,
  Select
} from "@jolly-pixel/ui";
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

function renderLimit(
  data: Record<string, number>
) {
  const commits: unknown[] = [];
  const rows = new FormRows<{ limit: number | "project"; }>();
  const context = {
    access: sceneAccess(),
    assets: {
      resolve: () => null
    },
    components: createSceneComponents(["limits", {
      components: [
        {
          definition: {
            type: "Limit",
            parse: (stored) => {
              return {
                limit: typeof stored.limit === "number" ? stored.limit : "project"
              };
            },
            create: () => null
          },
          label: "Limit",
          category: "3d",
          form: () => [
            rows.number(["limit"], "Face limit", {
              min: 4,
              auto: {
                value: "project",
                label: "Follow project"
              }
            })
          ]
        }
      ],
      assets: []
    }]),
    draft: {
      component: (entry: unknown) => entry,
      components: {
        commit: (_id: string, change: ComponentChange) => commits.push(change.applyTo(data))
      }
    },
    layerNames: {
      names: LayerNames.NONE
    }
  };
  const container = document.createElement("div");
  document.body.append(container);
  render(renderComponentBody({
    id: "limit",
    type: "Limit",
    data,
    assets: {}
  }, "actor", context as unknown as ComponentBodyContext), container);
  const follow = container.querySelector("jolly-checkbox[label=\"Follow project\"]");
  assert.ok(follow);

  return {
    commits,
    number: container.querySelector<NumberField>("jolly-number[label=\"Face limit\"]"),
    follow: (value: boolean) => follow.dispatchEvent(
      new CustomEvent("jolly-change", { detail: { value } })
    )
  };
}

describe("renderComponentBody automatic numbers", () => {
  afterEach(() => {
    document.body.replaceChildren();
  });

  test("hides the number while the field is automatic, and writes the lower bound when it stops", () => {
    const { commits, number, follow } = renderLimit({});

    assert.strictEqual(number, null);

    follow(false);
    assert.deepEqual(commits, [{ limit: 4 }]);
  });

  test("shows a set number, and unsets it to follow the automatic value again", () => {
    const { commits, number, follow } = renderLimit({ limit: 64 });

    assert.strictEqual(number?.value, 64);

    follow(true);
    assert.deepEqual(commits, [{}]);
  });
});
