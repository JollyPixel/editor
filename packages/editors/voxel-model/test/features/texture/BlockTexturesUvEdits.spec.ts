// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { UVRegion } from "@jolly-pixel/pixel-draw.renderer";

// Import Internal Dependencies
import type { ModelBlock } from "#src/scene/blocks/index.ts";
import {
  createTextureHarness,
  readUv,
  stackedAt
} from "./textureHarness.ts";

// CONSTANTS
const kOrigin = { x: 0, y: 0, width: 16, height: 16 };
const kMoved = { x: 64, y: 32, width: 16, height: 16 };

describe("BlockTextures UV edits", () => {
  test("writes a moved region to the model as one command, and none to the texture", () => {
    const { pixels, pixelEvents, uv, early, regionId, actions, storedUv } = createTextureHarness();
    const pixelChanges: unknown[] = [];
    pixels.on("change", (change) => pixelChanges.push(change));

    uv.move(regionId, kMoved);
    assert.deepEqual(readUv(early), [80, 32]);
    assert.deepEqual(storedUv(early), stackedAt(64, 32));
    assert.deepEqual(actions(), ["node-uv-changed"]);

    uv.rotate(regionId, "cw");
    uv.applyState(regionId, "unfolded");
    assert.deepEqual([pixelEvents, pixelChanges], [[], []]);
  });

  test("without UV rights puts a moved region back on the model's layout and sends nothing", () => {
    const { access, uv, early, regionId, changes } = createTextureHarness();
    access.grant("hierarchy");

    uv.move(regionId, kMoved);

    assert.deepEqual(changes, []);
    assert.deepEqual(uv.get(regionId)?.toLayout(), stackedAt(0));
    assert.deepEqual(readUv(early), [16, 0]);
  });

  test("applies a remote UV change to the region without echoing it", () => {
    const { document, early, changes, front } = createTextureHarness();

    document.applyRemote({
      action: "node-uv-changed",
      id: early.uuid,
      uv: stackedAt(64, 32)
    });

    assert.deepEqual(front(early), kMoved);
    assert.deepEqual(
      changes.map(({ command, origin }) => [command.action, origin]),
      [["node-uv-changed", "remote"]]
    );
  });

  test("writes a rotated region, turning each face's UVs a quarter clockwise", () => {
    const { uv, early, regionId, storedUv } = createTextureHarness();

    uv.rotate(regionId, "cw");

    assert.deepEqual([readUv(early, 0), readUv(early)], [[16, 0], [16, 16]]);
    assert.deepEqual(storedUv(early), {
      state: "stacked",
      rect: { ...kOrigin, rotation: 1 }
    });
  });

  test("maps a drag in progress, local or from a peer, without touching the region", () => {
    const { uv, early, regionId, textures, frames, changes, front } = createTextureHarness();
    const region = uv.get(regionId);
    assert.ok(region);

    uv.previewMove(regionId, kMoved);
    assert.deepEqual(readUv(early), [80, 32]);
    textures.previewPeerDrag(region.movedTo({ x: 32, y: 32 }));
    assert.deepEqual([readUv(early), frames.requested], [[48, 32], 1]);
    textures.previewPeerDrag(region.resized({ ...kOrigin, width: 24 }, "front"));
    assert.deepEqual(readUv(early), [24, 0]);

    assert.deepEqual([front(early), changes], [kOrigin, []]);
  });

  test("ignores regions and peer drags that belong to no block", () => {
    const { uv, early, textures, changes, frames } = createTextureHarness();

    uv.create({ id: "unrelated-region", width: 16, height: 16 });
    uv.move("unrelated-region", kMoved);
    textures.previewPeerDrag(new UVRegion({
      id: "block-missing",
      color: "#000000",
      state: "stacked",
      rect: kOrigin
    }));

    assert.deepEqual([changes, frames.requested], [[], 0]);
    assert.deepEqual(readUv(early), [16, 0]);
  });

  test("keeps each face on its own region and reflects the block, mirrored or added mirrored", () => {
    const { document, blocks, uv, early, regionId } = createTextureHarness();
    const flipAxes = { x: true, y: false, z: false };
    function assertMirrored(
      block: ModelBlock | undefined
    ): void {
      assert.ok(block);
      assert.deepEqual([readUv(block, 0)[0], readUv(block, 4)[0]], [0, 100]);
      assert.ok(block.mesh.geometry.getAttribute("position").getX(0) < 0);
    }
    uv.applyState(regionId, "free");
    uv.move(regionId, kOrigin, "right");
    uv.move(regionId, { ...kOrigin, x: 100 }, "left");

    document.transform(early.uuid, early.transform, { flipAxes });
    assertMirrored(early);

    const node = document.tree.nodes.block(early.uuid);
    assert.ok(node);
    document.applyRemote({
      action: "node-added",
      node: { ...node, id: "mirrored", flipAxes }
    });
    assertMirrored(blocks.get("mirrored"));
  });
});
