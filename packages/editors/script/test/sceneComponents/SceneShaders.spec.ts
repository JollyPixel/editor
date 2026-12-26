// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { SceneShaders } from "#src/sceneComponents/SceneShaders.ts";
import { sceneAssets } from "../helpers/sceneAssets.ts";

// CONSTANTS
const kReference = {
  kind: "shader",
  id: "water"
};

function shaderSource(
  material: string
): string {
  return `import { ${material} } from "three/webgpu";

export default () => new ${material}();
`;
}

describe("SceneShaders", () => {
  test("rebuilds the scene with each working version of an edited shader", async(context) => {
    const warn = context.mock.method(console, "warn", () => undefined);
    const { assets, edit, leases, nextLoad } = sceneAssets(context, {
      path: "shaders/Water.tsl.ts",
      source: shaderSource("MeshBasicNodeMaterial"),
      open: SceneShaders
    });
    function material(): string | undefined {
      return assets.resolve(kReference)?.createMaterial().material.type;
    }

    assert.strictEqual(assets.resolve(kReference), null);
    await nextLoad();
    assert.equal(material(), "MeshBasicNodeMaterial");

    edit("export default () => {");
    context.mock.timers.runAll();
    await new Promise(setImmediate);
    assert.equal(material(), "MeshBasicNodeMaterial");
    assert.match(String(warn.mock.calls[0]?.arguments[0]), /Water\.tsl\.ts.*kept its last working version/);

    edit(shaderSource("MeshStandardNodeMaterial"));
    context.mock.timers.runAll();
    await nextLoad();
    assert.equal(material(), "MeshStandardNodeMaterial");

    assets.dispose();
    assert.deepEqual(leases, { opened: 1, released: 1 });
  });
});
