// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  BlockNet,
  BlockTransform,
  type BlockNodeJSON,
  type UVLayoutData
} from "@jolly-pixel/asset.voxel-model/client";

// Import Internal Dependencies
import { blockRegionId } from "#src/features/texture/blockRegionId.ts";
import {
  TEXTURE_SIZE,
  createTextureHarness,
  readUv,
  stackedAt
} from "./textureHarness.ts";

// CONSTANTS
const kTorso = { uuid: "torso" };
const kTorsoRegion = blockRegionId(kTorso.uuid);

function torso(
  uv: UVLayoutData
): BlockNodeJSON {
  return {
    kind: "block",
    id: kTorso.uuid,
    parentId: null,
    name: "Torso",
    transform: BlockTransform.create(),
    flipAxes: { x: false, y: false, z: false },
    shape: { type: "box" },
    uv
  };
}

function createSnapshotHarness() {
  const harness = createTextureHarness();

  return {
    ...harness,
    torsoUv: () => readUv(harness.blocks.get(kTorso.uuid)),
    load: (uv: UVLayoutData) => harness.document.load({
      nodes: [torso(uv)],
      materials: [],
      animationSets: [],
      referenceImage: null
    })
  };
}

describe("BlockTextures texture", () => {
  test("shares one texture across existing and future blocks until disposed", () => {
    const { early, addBlock, blocks, textures } = createTextureHarness();
    const { texture } = early;

    assert.ok(texture);
    assert.equal(addBlock().texture, texture);
    textures.dispose();
    assert.equal(blocks.texture, null);
  });

  test("maps many blocks without a listener leak warning", (t) => {
    const warn = t.mock.method(console, "warn", () => undefined);
    const { addBlock } = createTextureHarness();

    for (let index = 0; index < 16; index++) {
      addBlock();
    }

    assert.equal(warn.mock.callCount(), 0);
  });

  test("owns block regions until disposed, and leaves the texture its own", () => {
    const { pixels, pixelEvents, uv, regionId, textures } = createTextureHarness();
    assert.equal(pixels.ownsUvRegion(regionId), false);
    assert.equal(pixels.ownsUvRegion("texture-region"), true);

    uv.create({ id: "texture-region", width: 4, height: 4 });
    assert.deepEqual(pixelEvents.map(({ action }) => action), ["uv-region-created"]);

    textures.dispose();
    assert.equal(pixels.ownsUvRegion(regionId), true);
  });
});

describe("BlockTextures model layouts", () => {
  test("maps stored, added, remote and default layouts onto the meshes", () => {
    const { document, blocks, early, regionId, addBlock, uv, actions } = createTextureHarness();
    assert.equal(uv.get(regionId)?.name, "Block");
    assert.deepEqual(readUv(early), [16, 0]);
    assert.deepEqual(readUv(addBlock({ uv: stackedAt(64) })), [80, 0]);

    document.applyRemote({ action: "node-added", node: torso(stackedAt(32)) });
    assert.deepEqual(readUv(blocks.get("torso")), [48, 0]);

    const head = uv.get(blockRegionId(addBlock({ name: "Head" }).uuid));
    assert.deepEqual([head?.name, head?.state], ["Head", "unfolded"]);
    assert.deepEqual(actions(), ["node-added", "node-added", "node-added"]);
  });

  test("rebinds a reshaped block's new mesh to the layout that came with the shape", () => {
    const { early, regionId, document, uv } = createTextureHarness();
    const plane = { type: "plane" } as const;

    document.updateShape(early.uuid, plane, BlockNet.create({ x: 32, y: 0 }, plane));

    assert.deepEqual(uv.get(regionId)?.slots, ["top"]);
    assert.deepEqual(readUv(early), [48, 0]);
  });

  test("a rename of either origin renames the region in place, still mapped onto the mesh", () => {
    const { document, early, regionId, uv } = createTextureHarness();
    const before = uv.get(regionId)?.toJSON();

    document.rename(early.uuid, "Chest");
    assert.deepEqual(uv.get(regionId)?.toJSON(), { ...before, name: "Chest" });
    document.applyRemote({ action: "node-renamed", id: early.uuid, name: "Belly" });
    assert.equal(uv.get(regionId)?.name, "Belly");

    uv.move(regionId, { x: 32, y: 0, width: 16, height: 16 });
    assert.deepEqual(readUv(early), [48, 0]);
  });

  test("a snapshot's layout wins over a region the texture carries, and stays bound to the mesh", () => {
    const { uv, load, front, torsoUv } = createSnapshotHarness();
    uv.create({ id: kTorsoRegion, width: 16, height: 16 });
    uv.move(kTorsoRegion, { x: 64, y: 32, width: 16, height: 16 });

    load(stackedAt(32));

    assert.equal(uv.get(kTorsoRegion)?.name, "Torso");
    assert.deepEqual(front(kTorso), { x: 32, y: 0, width: 16, height: 16 });
    assert.deepEqual(torsoUv(), [48, 0]);
    uv.move(kTorsoRegion, { x: 0, y: 0, width: 16, height: 16 });
    assert.deepEqual(torsoUv(), [16, 0]);
  });

  test("a snapshot drops the regions of missing blocks and updates the ones it keeps in place", () => {
    const { uv, regionId, load, front, torsoUv } = createSnapshotHarness();
    const deleted: string[] = [];
    uv.on("region-deleted", ({ region }) => deleted.push(region.id));
    uv.create({ id: "unrelated", width: 16, height: 16 });

    load(stackedAt(0));
    load(stackedAt(32));

    assert.deepEqual(deleted, [regionId]);
    assert.ok(uv.get("unrelated"));
    assert.deepEqual(front(kTorso), { x: 32, y: 0, width: 16, height: 16 });
    assert.deepEqual(torsoUv(), [48, 0]);
  });

  test("keeps every block region through a texture snapshot, remapped when its size changes", (t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const { pixels, early, front } = createTextureHarness();
    const { x, y } = TEXTURE_SIZE;

    pixels.loadSnapshot({ size: TEXTURE_SIZE, pixels: new Uint8ClampedArray(x * y * 4) });
    assert.deepEqual(front(early), { x: 0, y: 0, width: 16, height: 16 });
    assert.deepEqual(readUv(early), [16, 0]);

    pixels.resize({ x: x * 2, y });
    assert.deepEqual(readUv(early), [8, 0]);
  });

  test("deletes a block's region when the block is removed", () => {
    const { document, early, regionId, uv } = createTextureHarness();

    document.remove(early.uuid);

    assert.equal(uv.get(regionId), undefined);
  });
});

describe("BlockTextures selection, locks and visibility", () => {
  test("selecting a block selects its region, and the reverse", () => {
    const { selection, early, regionId, addBlock, uv } = createTextureHarness();
    const other = addBlock({ uv: stackedAt(32) });

    selection.select(early.uuid);
    assert.equal(uv.selectedRegionId, regionId);
    uv.select(blockRegionId(other.uuid));
    assert.equal(selection.selected, other.uuid);
    uv.select(null);
    assert.equal(selection.selected, null);
  });

  test("locks the regions of a locked block and of a locked folder's blocks, until disposed", () => {
    const { document, uv, early, regionId, addBlock, storedUv, textures } = createTextureHarness();
    const folder = document.addFolder({ name: "Folder" });
    assert.ok(folder !== null);
    const nested = addBlock({ parentId: folder, uv: stackedAt(32) });
    function locked() {
      return [uv.isLocked(regionId), uv.isLocked(blockRegionId(nested.uuid))];
    }

    document.lock(early.uuid, true);
    document.lock(folder, true);
    assert.deepEqual(locked(), [true, true]);
    assert.equal(uv.move(regionId, { x: 64, y: 32, width: 16, height: 16 }), false);
    assert.deepEqual(storedUv(early), stackedAt(0));

    document.lock(early.uuid, false);
    document.move(nested.uuid, null);
    assert.deepEqual(locked(), [false, false]);

    document.lock(early.uuid, true);
    textures.dispose();
    assert.deepEqual(locked(), [false, false]);
  });

  test("hides the regions of hidden blocks, selected or not, until shown, removed or disposed", () => {
    const { blocks, selection, uv, early, regionId, addBlock, textures } = createTextureHarness();
    const other = addBlock({ uv: stackedAt(32) });
    const otherId = blockRegionId(other.uuid);
    uv.showAll = true;
    function visible() {
      return [uv.isVisible(regionId), uv.isVisible(otherId)];
    }

    blocks.changeVisibility([early.uuid], false);
    selection.select(early.uuid);
    assert.equal(uv.selectedRegionId, regionId);
    assert.deepEqual(visible(), [false, true]);
    assert.equal(uv.isVisible(blockRegionId(addBlock({ uv: stackedAt(64) }).uuid)), true, "added meanwhile");
    blocks.changeVisibility([early.uuid], true);
    assert.deepEqual(visible(), [true, true]);

    blocks.showOnly([other.uuid]);
    assert.deepEqual(visible(), [false, true]);
    textures.dispose();
    assert.deepEqual(visible(), [true, true]);

    const { document: model, uv: map, early: hidden, blocks: views } = createTextureHarness();
    views.changeVisibility([hidden.uuid], false);
    model.remove(hidden.uuid);
    assert.deepEqual([...map.hiddenIds], []);
  });
});
