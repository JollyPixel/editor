// Import Node.js Dependencies
import {
  afterEach,
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { SceneDocument } from "@jolly-pixel/asset.scene/client";
import type { SceneComponentKind } from "@jolly-pixel/asset.scene/contract";
import { LayerNames } from "@jolly-pixel/editor.host";
import {
  Mixed,
  type Button,
  type LayerGrid,
  type Select,
  type Text
} from "@jolly-pixel/ui";

// Import Internal Dependencies
import "#src/features/inspector/InspectorPanel.ts";
import {
  renderHintChoice,
  withRenderHint
} from "#src/features/inspector/renderHints.ts";
import { transformPatch } from "#src/features/inspector/transformPatch.ts";
import {
  at,
  component,
  houseLevel
} from "../helpers/levels.ts";
import { TestSceneAccess } from "../helpers/sceneAccess.ts";
import { createSceneComponents } from "../helpers/sceneComponents.ts";
import { createSceneEditing } from "../helpers/sceneEditing.ts";

// CONSTANTS
const kHeroKind: SceneComponentKind = {
  definition: {
    type: "Patched",
    parse: (data) => data,
    create: () => null
  },
  label: "Hero",
  category: "logic",
  form: () => [],
  requires: () => ["Probe"]
};
const kProbeKind: SceneComponentKind = {
  ...kHeroKind,
  definition: {
    ...kHeroKind.definition,
    type: "Rebuilt",
    className: "Probe"
  },
  label: "Probe",
  requires: undefined
};

async function inspectOverriddenInstance() {
  const { level, scenes } = houseLevel();
  level.rename("home/door", "Front door");
  const houseAccess = new TestSceneAccess();
  const scene = createSceneEditing(level, {
    scenes,
    sceneAccess: { house: houseAccess }
  });
  scene.selection.select(["home"]);
  const inspector = document.createElement("jolly-scene-inspector");
  document.body.append(inspector);
  inspector.attach(scene.editing);
  await inspector.updateComplete;

  return {
    ...scene,
    houseAccess,
    inspector,
    level,
    query<TElement extends Element>(
      selector: string
    ): TElement {
      const element = inspector.renderRoot.querySelector<TElement>(selector);
      assert.ok(element);

      return element;
    },
    async change(
      field: Element,
      value: unknown
    ): Promise<void> {
      field.dispatchEvent(new CustomEvent("jolly-change", { detail: { value } }));
      await inspector.updateComplete;
    }
  };
}

describe("InspectorPanel", () => {
  afterEach(() => {
    document.body.replaceChildren();
  });

  test("writes the rendering hint and layers picked for the actor, read-only for a viewer", async() => {
    const { access, inspector, level, query, change } = await inspectOverriddenInstance();
    const name = query<Text>("jolly-text[label=\"Name\"]");
    const isStatic = query<Select<string>>("jolly-select[label=\"Static\"]");
    const layers = query<LayerGrid>("jolly-layer-grid[label=\"Layers\"]");
    assert.deepEqual([isStatic.value, layers.value], ["inherit", 1]);
    assert.equal(layers.labelPosition, "top");
    assert.deepEqual([name.readonly, layers.readonly], [false, false]);

    await change(isStatic, "on");
    await change(layers, 0b101);
    assert.deepEqual(level.tree.node("home")?.render, { static: true });
    assert.equal(level.tree.actor("home")?.layers, 0b101);
    assert.deepEqual([isStatic.value, layers.value], ["on", 0b101]);

    access.viewOnly();
    await inspector.updateComplete;
    assert.deepEqual([name.readonly, layers.readonly], [true, true]);
  });

  test("names the layer cells after the project's render layers, live", async() => {
    const { inspector, layerNames, query } = await inspectOverriddenInstance();
    const layers = query<LayerGrid>("jolly-layer-grid[label=\"Layers\"]");
    assert.deepEqual(layers.names, {});

    layerNames.names = new LayerNames({
      render: ["World", "", "UI"],
      collision: ["Players"]
    });
    await inspector.updateComplete;

    assert.deepEqual(layers.names, { 0: "World", 2: "UI" });
  });

  test("Apply to prefab turns off as soon as the prefab scene refuses an override", async() => {
    const { houseAccess, inspector, query } = await inspectOverriddenInstance();
    const apply = query<Button>("jolly-button[label=\"Apply overrides to prefab\"]");
    assert.equal(apply.disabled, false);

    houseAccess.withhold("hierarchy");
    await inspector.updateComplete;

    assert.equal(apply.disabled, true);
  });

  test("warns until the actor has what a component requires, counting its template's components", async() => {
    const level = new SceneDocument();
    level.addTemplate({
      id: "equipped",
      name: "Equipped",
      components: [component("template-probe", "Rebuilt")]
    });
    level.addActor({
      id: "instance",
      name: "Instance",
      template: { id: "equipped" },
      components: [component("instance-hero", "Patched")]
    });
    level.addActor({
      id: "plain",
      name: "Plain",
      components: [component("plain-hero", "Patched")]
    });
    const { editing, selection } = createSceneEditing(level, {
      components: createSceneComponents(["heroes", { components: [kHeroKind, kProbeKind] }])
    });
    const inspector = document.createElement("jolly-scene-inspector");
    document.body.append(inspector);
    inspector.attach(editing);
    async function warnings(): Promise<(string | undefined)[]> {
      await inspector.updateComplete;

      return Array.from(
        inspector.renderRoot.querySelectorAll("jolly-message[tone=\"warning\"]"),
        ({ textContent }) => textContent?.trim()
      );
    }

    selection.focus({ ownerId: "plain", componentId: "plain-hero" });
    assert.deepEqual(await warnings(), ["Hero requires the Probe component on this actor."]);

    level.addComponent("plain", component("plain-probe", "Rebuilt"));
    assert.deepEqual(await warnings(), []);

    selection.focus({ ownerId: "instance", componentId: "instance-hero" });
    assert.deepEqual(await warnings(), []);
    assert.ok(inspector.renderRoot.querySelector("jolly-folder[label=\"Hero\"]"));
  });
});

test("a rendering hint shows as inherited while unset, and changes without the other one", () => {
  assert.deepEqual([undefined, true, false].map(renderHintChoice), ["inherit", "on", "off"]);

  assert.deepEqual(withRenderHint({ batch: true }, "static", "off"), { batch: true, static: false });
  assert.deepEqual(withRenderHint({ static: true, batch: true }, "static", "inherit"), { batch: true });
  assert.deepEqual(withRenderHint(undefined, "batch", "inherit"), {});
});

test("transformPatch patches only the reported row, changed or not, keeping its mixed axes", () => {
  const current = {
    position: at(1, 2, 3),
    rotation: at(0, 200),
    scale: at(1, 1.2, 1)
  };

  assert.deepEqual(
    transformPatch({
      field: "position",
      value: { ...current, position: at(5, 2, 3), scale: at(9, 9, 9) }
    }, current),
    { position: at(5, 2, 3) }
  );
  assert.deepEqual(transformPatch({ field: "scale", value: { ...current } }, current), {
    scale: current.scale
  });
  assert.deepEqual(
    transformPatch({
      field: "rotation",
      value: { ...current, rotation: { x: 45, y: Mixed, z: 0 } }
    }, current),
    { rotation: at(45, 200) }
  );
  assert.deepEqual(
    transformPatch({
      field: "rotation",
      value: { ...current, rotation: Mixed }
    }, current),
    {}
  );
});
