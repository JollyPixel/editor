// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { createHierarchyFixture } from "../fixtures/hierarchy.ts";

describe("ModelHierarchy.transform", () => {
  const kWide = { x: 2, y: 1, z: 1 };

  test("a resize carries the block's UV net along at the same texel density", () => {
    const { document, hierarchy, commands } = createHierarchyFixture();
    const crate = hierarchy.createBlock("Crate", null);
    assert.ok(crate !== null);
    const block = document.tree.nodes.block(crate);
    assert.ok(block);
    commands.length = 0;

    assert.equal(hierarchy.transform(crate, { ...block.transform, size: kWide }), true);

    assert.deepEqual(commands.map(({ action }) => action), ["node-transformed", "node-uv-changed"]);
    const resized = document.tree.nodes.block(crate);
    const front = resized?.uv.faces?.front;
    assert.ok(front !== undefined && !("shape" in front));
    assert.deepEqual(resized?.transform.size, kWide);
    assert.deepEqual([front.width, front.height], [32, 16]);
  });

  test("leaves the UV net alone when the size stays or UV edits are not allowed", () => {
    const { access, document, hierarchy, commands } = createHierarchyFixture();
    const crate = hierarchy.createBlock("Crate", null);
    assert.ok(crate !== null);
    const block = document.tree.nodes.block(crate);
    assert.ok(block);
    commands.length = 0;

    hierarchy.transform(crate, { ...block.transform, position: { x: 3, y: 0, z: 0 } });
    access.grant("transforms");
    hierarchy.transform(crate, { ...block.transform, size: kWide });

    assert.deepEqual(commands.map(({ action }) => action), ["node-transformed", "node-transformed"]);
    assert.deepEqual(document.tree.nodes.block(crate)?.uv, block.uv);
  });

  test("refuses a missing block, a block a peer holds and a model without transform rights", () => {
    const peer = {};
    const { access, document, hierarchy, commands } = createHierarchyFixture({
      lockedBy: (uuid) => (uuid === "held" ? peer : null)
    });
    const crate = hierarchy.createBlock("Crate", null);
    assert.ok(crate !== null);
    const block = document.tree.nodes.block(crate);
    assert.ok(block);
    commands.length = 0;

    assert.equal(hierarchy.transform("missing", block.transform), false);
    assert.equal(hierarchy.transform("held", block.transform), false);
    access.grant("hierarchy");
    assert.equal(hierarchy.transform(crate, { ...block.transform, size: kWide }), false);
    assert.deepEqual(commands, []);
  });
});
