// Import Node.js Dependencies
import {
  afterEach,
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type { SceneComponentJSON } from "@jolly-pixel/asset.scene/client";
import type { NamedSceneComponentPackage } from "@jolly-pixel/asset.scene/contract";
import type { Select } from "@jolly-pixel/ui";

// Import Internal Dependencies
import { renderBody } from "../helpers/componentBody.ts";
import {
  component,
  lampLevel
} from "../helpers/levels.ts";
import { ANCHORED_COMPONENTS } from "../helpers/probeComponents.ts";
import { createSceneComponents } from "../helpers/sceneComponents.ts";
import { createSceneEditing } from "../helpers/sceneEditing.ts";

afterEach(() => {
  document.body.replaceChildren();
});

describe("renderComponentBody references", () => {
  const kPortal: NamedSceneComponentPackage = ["portals", {
    components: [
      {
        definition: {
          type: "Portal",
          parse: ({ behavior }) => {
            return { behavior };
          },
          create: () => null
        },
        label: "Portal",
        category: "logic",
        form: () => [
          { control: "reference", slot: "property:owner", label: "Owner" },
          { control: "reference", slot: "property:exit", label: "Exit", component: "Gate" }
        ],
        classNames: ({ behavior }) => [behavior, "Gate"],
        describe: ({ behavior }) => {
          return { label: behavior };
        }
      }
    ]
  }];

  function portal(
    id: string,
    bindings: SceneComponentJSON["bindings"] = {}
  ): SceneComponentJSON {
    return { ...component(id, "Portal", { behavior: `${id}-gate` }), bindings };
  }

  function renderPortal(
    bindings: SceneComponentJSON["bindings"] = {}
  ) {
    const level = lampLevel();
    level.addComponent("lamp", portal("lit"));
    level.addActor({
      id: "hall",
      name: "Hall",
      components: [portal("start", bindings), component("sun", "Light")]
    });
    const { editing, document: { tree } } = createSceneEditing(level, {
      components: createSceneComponents(ANCHORED_COMPONENTS, kPortal)
    });
    const start = tree.component("start") as SceneComponentJSON;
    const body = renderBody(start, editing);
    function select(
      label: string
    ): Select<string> {
      const field = body.query<Select<string>>(`jolly-select[label="${label}"]`);
      assert.ok(field);

      return field;
    }

    return {
      body,
      select,
      saved: () => tree.component("start")?.bindings
    };
  }

  test("offers the actors of the scene, and the components of the class with those inside instances", () => {
    const { select } = renderPortal();

    assert.deepEqual(select("Owner").options, [
      { value: "", label: "None" },
      { value: "lamp-1", label: "Lamp 1" },
      { value: "lamp-1/bulb", label: "Bulb", group: "Lamp 1" },
      { value: "hall", label: "Hall" }
    ]);
    assert.deepEqual(select("Exit").options, [
      { value: "", label: "None" },
      { value: "lamp-1/lit", label: "lit-gate", group: "Lamp 1" },
      { value: "start", label: "start-gate", group: "Hall" }
    ]);
  });

  test("writes the pick as a binding, and removes it for None", () => {
    const { body, saved } = renderPortal();

    body.change("jolly-select[label=\"Owner\"]", "lamp-1/bulb");
    body.change("jolly-select[label=\"Exit\"]", "lamp-1/lit");
    assert.deepEqual(saved(), {
      "property:owner": { actor: "lamp-1/bulb" },
      "property:exit": { component: "lamp-1/lit" }
    });

    body.change("jolly-select[label=\"Owner\"]", "");
    assert.deepEqual(saved(), { "property:exit": { component: "lamp-1/lit" } });
  });

  test("keeps showing a target that is gone, out of reach or of another class", () => {
    const { select } = renderPortal({
      "property:owner": { actor: "removed" },
      "property:exit": { component: "sun" }
    });

    assert.strictEqual(select("Owner").value, "removed");
    assert.deepEqual(select("Owner").options.at(-1), { value: "removed", label: "Missing" });
    assert.deepEqual(
      select("Exit").options.at(-1),
      { value: "sun", label: "Directional light (needs Gate)" }
    );

    const outside = renderPortal({
      "property:owner": { actor: "bulb" },
      "property:exit": { component: "lit" }
    });
    assert.deepEqual(
      outside.select("Owner").options.at(-1),
      { value: "bulb", label: "Bulb (out of scope)" }
    );
    assert.deepEqual(
      outside.select("Exit").options.at(-1),
      { value: "lit", label: "lit-gate (out of scope)" }
    );
  });
});
