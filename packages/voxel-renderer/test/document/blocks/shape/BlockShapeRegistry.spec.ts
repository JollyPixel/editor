// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { type BlockShape, BlockShapeRegistry } from "../../../../src/document/blocks/shape/index.ts";

function makeShape(
  id: string
): BlockShape {
  return {
    id,
    collisionHint: "box",
    faces: [],
    occludes: () => false
  };
}

describe("BlockShapeRegistry", () => {
  it("keeps shapes in registration order, the last one of an id winning in place", () => {
    const registry = new BlockShapeRegistry();
    assert.equal(registry.has("first"), false);
    assert.equal(registry.get("first"), undefined);
    const [first, second, replacement] = ["first", "second", "first"].map(makeShape);
    assert.equal(registry.registerMany(new Set([first, second])), registry);
    assert.deepEqual([...registry], [first, second]);
    assert.equal(registry.register(replacement), registry);
    assert.equal(registry.get("first"), replacement);
    assert.equal(registry.has("first"), true);
    assert.deepEqual([...registry.ids()], ["first", "second"]);
    assert.equal(registry.version, 3);
  });

  it("creates an independent default registry on each call", () => {
    const registry = BlockShapeRegistry.createDefault();
    const other = BlockShapeRegistry.createDefault();
    const builtIn = [...registry.ids()];
    registry.register(makeShape("custom"));
    assert.deepEqual([...registry.ids()], [...builtIn, "custom"]);
    assert.deepEqual([...other.ids()], builtIn);
  });
});
