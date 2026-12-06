// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { SceneDocument } from "@jolly-pixel/asset.scene/client";
import { Systems } from "@jolly-pixel/ecs";

// Import Internal Dependencies
import {
  createProbeBinding,
  Probe
} from "../helpers/probeComponents.ts";
import { createSceneBinding } from "../helpers/sceneBinding.ts";

describe("SceneBinding assets", () => {
  test("rebuilds only the components whose slots reference a refreshed asset", () => {
    const document = new SceneDocument();
    document.addActor({
      name: "Shaded",
      components: [
        { id: "water", type: "Patched", data: {}, assets: { shader: { kind: "shader", id: "water" } } },
        { id: "lava", type: "Patched", data: {}, assets: { shader: { kind: "shader", id: "lava" } } }
      ]
    });
    const { binding } = createProbeBinding(document);
    const water = binding.component("water");
    const lava = binding.component("lava");
    let changes = 0;
    binding.subscribe("actorsChange", () => changes++);

    binding.refreshAsset("water");
    binding.refreshAsset("unused");

    assert.notStrictEqual(binding.component("water"), water);
    assert.notStrictEqual(binding.component("water"), null);
    assert.strictEqual(binding.component("lava"), lava);
    assert.equal(changes, 1);
  });

  test("builds a component that waited for a refreshed asset", () => {
    const loaded = new Set<string>();
    const document = new SceneDocument();
    document.addActor({
      name: "Crate",
      components: [
        { id: "crate", type: "Model", data: {}, assets: { model: { kind: "model", id: "crate" } } }
      ]
    });
    const { binding } = createSceneBinding(
      document,
      new Systems.ComponentDefinitions().register({
        type: "Model",
        parse: () => "crate",
        create: (actor, label) => (loaded.has(label) ? actor.addComponentAndGet(Probe, { label }) : null)
      })
    );
    assert.strictEqual(binding.component("crate"), null);

    loaded.add("crate");
    binding.refreshAsset("crate");

    assert.strictEqual((binding.component("crate") as Probe).label, "crate");
  });
});
