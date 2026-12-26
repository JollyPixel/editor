// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three/webgpu";
import { AssetReference } from "@jolly-pixel/asset";

// Import Internal Dependencies
import { FontAssetType } from "../../../src/assets/loaders/FontAssetLoader.ts";
import { TextDefinition } from "../../../src/components/renderers/text/TextDefinition.ts";
import {
  TextRenderer,
  type TextRendererOptions
} from "../../../src/components/renderers/text/TextRenderer.ts";
import { countDisposals } from "../../helpers/countDisposals.ts";
import {
  createTestContext,
  createTestWorld
} from "../../helpers/scene/testWorld.ts";
import { blockFont } from "../../helpers/text/blockFont.ts";

function createText(
  options: TextRendererOptions
): TextRenderer<unknown> {
  const world = createTestWorld({ assetCoordinator: { get: () => blockFont() } });

  return world.createActor("label").addComponentAndGet(TextRenderer, options);
}

function measure(
  renderer: TextRenderer<unknown>
): THREE.Box3 {
  return new THREE.Box3().setFromObject(renderer.threeMesh);
}

describe("Components.Renderers.TextRenderer", () => {
  test("draws nothing until it has a font", () => {
    const renderer = createText({ text: "AA", asset: new AssetReference("font", FontAssetType) });
    assert.ok(measure(renderer).isEmpty());
    renderer.awake();
    assert.ok(!measure(renderer).isEmpty());
  });

  test("extrudes around the actor plane, aligned on the actor origin", () => {
    for (const [align, min, max] of [
      [undefined, -0.65, 0.65],
      ["left", 0, 1.3],
      ["right", -1.3, 0]
    ] as const) {
      const box = measure(createText({ font: blockFont(), text: "AA", depth: 0.4, align }));

      assert.ok(box.min.distanceTo({ x: min, y: 0, z: -0.2 }) < 1e-6, String(align));
      assert.ok(box.max.distanceTo({ x: max, y: 0.7, z: 0.2 }) < 1e-6, String(align));
    }
  });

  test("rebuilds the geometry only when the text shape changes", () => {
    const renderer = createText({ font: blockFont(), text: "A" });
    const { geometry, material } = renderer.threeMesh;
    const disposals = countDisposals(geometry);
    renderer.configure({ material: { color: "#ff0000" } });

    assert.strictEqual(renderer.threeMesh.geometry, geometry);
    assert.notStrictEqual(renderer.threeMesh.material, material);
    assert.equal(renderer.threeMesh.material.color.getHexString(), "ff0000");
    renderer.configure({ text: "AA" });
    assert.notStrictEqual(renderer.threeMesh.geometry, geometry);
    assert.equal(disposals(), 1);
  });
});

describe("Components.TextDefinition", () => {
  test("captures a live text as the data it was built from, with or without its font", () => {
    const definition = new TextDefinition();
    const data = definition.parse({
      text: "A",
      size: 2,
      bevel: true,
      align: "right",
      material: { color: "#00ff00", emissive: "#112233" },
      castShadow: true
    });
    for (const font of [blockFont(), null]) {
      const component = definition.create(
        createTestWorld().createActor("label"),
        data,
        createTestContext(definition, { font })
      );

      assert.equal(component.font, font);
      assert.deepEqual(definition.parse(definition.capture(component)), data);
    }
    assert.deepEqual([data.text, data.size, data.align], ["A", 2, "right"]);
    assert.equal(definition.parse({ align: "justify" }).align, "center");
  });
});
