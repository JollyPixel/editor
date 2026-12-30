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
import {
  FormRows,
  type NamedSceneComponentPackage
} from "@jolly-pixel/asset.scene/contract";
import type {
  NumberField,
  Select
} from "@jolly-pixel/ui";
import * as THREE from "three/webgpu";

// Import Internal Dependencies
import { renderBody } from "../helpers/componentBody.ts";
import { component } from "../helpers/levels.ts";
import { createSceneComponents } from "../helpers/sceneComponents.ts";

// CONSTANTS
const kLimits: NamedSceneComponentPackage = ["limits", {
  components: [
    {
      definition: {
        type: "Limit",
        parse: ({ limit }) => {
          return { limit: typeof limit === "number" ? limit : "project" };
        },
        create: () => null
      },
      label: "Limit",
      category: "3d",
      form: () => [
        new FormRows<{ limit: number | "project"; }>().number(["limit"], "Face limit", {
          min: 4,
          auto: {
            value: "project",
            label: "Follow project"
          }
        })
      ]
    }
  ]
}];

afterEach(() => {
  document.body.replaceChildren();
});

describe("renderComponentBody bindings", () => {
  const kSource = "jolly-select[label=\"banks source\"]";

  function renderWater(
    banks: SceneBindingJSON | null
  ) {
    const changes: unknown[] = [];
    const uniforms = {
      banks: new THREE.Texture(),
      banksU: new THREE.Vector4(),
      banksV: new THREE.Vector4()
    };
    const terrain = {
      actor: { name: "Island" },
      fieldOutputs: { footprint: "Footprint", slice: "Height slice" },
      fieldAt: () => null
    };
    const body = renderBody({
      ...component("surface", "Mesh", {}, { shader: { id: "water", kind: "shader" } }),
      bindings: { banks }
    }, {
      actions: {
        changeComponentBindings: (...change: unknown[]) => changes.push(change)
      },
      assets: {
        resolve: () => {
          return { uniforms };
        }
      },
      live: {
        components: () => [
          { id: "terrain", component: terrain },
          { id: "lamp", component: { actor: { name: "Lamp" } } }
        ].values()
      }
    });
    const select = body.query<Select<string>>(kSource);
    assert.ok(select);

    return {
      changes,
      select,
      pick: (value: string) => body.change(kSource, value)
    };
  }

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
    for (const [banks, value] of [
      [{ component: "reef", output: "slice" }, "reef#slice"],
      [{ component: "terrain" }, "terrain#"],
      [{ actor: "island" }, "island#"]
    ] as const) {
      const { select } = renderWater(banks);
      assert.strictEqual(select.value, value);
      assert.deepEqual(select.options.at(-1), { value, label: "Missing source" });
    }
  });
});

test("an automatic number shows once set to its lower bound, and is unset to follow again", () => {
  for (const [data, shown, follow, committed] of [
    [{}, undefined, false, { limit: 4 }],
    [{ limit: 64 }, 64, true, {}]
  ] as const) {
    const commits: unknown[] = [];
    const { query, change } = renderBody(component("limit", "Limit", data), {
      components: createSceneComponents(kLimits),
      draft: {
        component: (stored: unknown) => stored,
        components: {
          commit: (_id: string, edit: ComponentChange) => commits.push(edit.applyTo(data))
        }
      }
    });
    assert.strictEqual(query<NumberField>("jolly-number[label=\"Face limit\"]")?.value, shown);

    change("jolly-checkbox[label=\"Follow project\"]", follow);

    assert.deepEqual(commits, [committed]);
  }
});
