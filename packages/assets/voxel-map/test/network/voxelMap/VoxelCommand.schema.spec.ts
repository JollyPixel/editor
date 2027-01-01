// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { assertVerdicts } from "@jolly-pixel/asset.common/testing";
import { MessageParser } from "@jolly-pixel/network";

// Import Internal Dependencies
import { voxelCommandProtocol } from "#src/network/voxelMap/VoxelCommand.schema.ts";
import {
  EMPTY_WORLD,
  HEADER,
  ORIGIN,
  patchCommand,
  templateCommands
} from "../../helpers/commands.ts";

// CONSTANTS
const kParser = new MessageParser(voxelCommandProtocol);

function layer(
  action: string,
  metadata: object
): object {
  return { action, layerId: "Ground", metadata };
}

function object(
  action: string,
  metadata: object
): object {
  return { action, layerName: "Spawns", metadata };
}

function blocksetAdded(
  fields: object
): object {
  return { action: "blockset-added", blockset: { id: "stone", ...fields } };
}

describe("voxelCommandProtocol", () => {
  test("parses a command to its action, and refuses a malformed header", () => {
    const command = patchCommand([0, 0, 0, 1, 0]);
    const parsed = kParser.parse(command);

    assert.ok(parsed.ok);
    assert.equal(parsed.val.event, "voxels-patched");
    assertVerdicts(kParser, [], [
      { ...command, clientId: 42 },
      { not: "a command" }
    ], HEADER);
  });

  test("refuses blockset document commands and the actions it replaced", () => {
    assertVerdicts(kParser, [], [
      { action: "block-defined", block: { id: 1 } },
      { action: "block-moved", blockId: 1, toIndex: 0 },
      { action: "material-group-defined", group: { id: "gold" } },
      { action: "blockset-resized", blocksetId: "stone", tileSize: 64 },
      layer("voxel-set", { position: ORIGIN, blockId: 1 }),
      layer("voxel-removed", { position: ORIGIN }),
      layer("voxels-set", { entries: [{ position: ORIGIN, blockId: 1 }] }),
      layer("voxels-removed", { entries: [{ position: ORIGIN }] }),
      layer("reordered", { direction: "up" })
    ], HEADER);
  });

  test("takes a blockset from an asset, or from a URL with its tile size", () => {
    const src = "asset-stone";
    assertVerdicts(kParser, [
      blocksetAdded({ src, tileSize: 32 }),
      blocksetAdded({ src, tileSize: 32, slot: 3 }),
      blocksetAdded({ asset: { id: "asset-stone", kind: "blockset" } }),
      { action: "blockset-removed", blocksetId: "stone" }
    ], [
      blocksetAdded({ src }),
      blocksetAdded({ tileSize: 32 }),
      blocksetAdded({ asset: { id: "asset-stone" } }),
      blocksetAdded({ src, tileSize: 0 }),
      blocksetAdded({ src, tileSize: 8192 }),
      blocksetAdded({ src, tileSize: 16, id: "" }),
      blocksetAdded({ src, tileSize: 16, slot: 128 })
    ], HEADER);
  });

  test("takes patches made of integers only", () => {
    const patch = { palette: [1, 0, 2, 16], cells: [0, 0, 0, 0, -4, 2, 8, 1] };
    assertVerdicts(kParser, [
      layer("voxels-patched", patch),
      layer("voxels-patched", { ...patch, partners: [0, 1] })
    ], [
      layer("voxels-patched", { ...patch, cells: [0, 0, 0.5, 0] }),
      layer("voxels-patched", { ...patch, partners: [0.5, 1] }),
      layer("voxels-patched", { cells: [0, 0, 0, 1, 0] })
    ], HEADER);
  });

  test("takes layer commands with every field they need", () => {
    const transform = { rotation: 1, flipX: false, flipZ: false, flipY: true };
    const options = { name: "Copy" };
    assertVerdicts(kParser, [
      layer("added", { name: "Ground", rank: "V", options: {} }),
      layer("cloned", { cloneId: "copy", rank: "k", options }),
      layer("layer-moved", { rank: "0V" }),
      layer("layer-transformed", transform),
      layer("position-updated", { position: ORIGIN })
    ], [
      layer("added", { options: {} }),
      layer("cloned", { options }),
      layer("layer-moved", { rank: "V0" }),
      layer("layer-moved", { toIndex: 0 }),
      layer("layer-transformed", { rotation: 1 }),
      layer("position-updated", { delta: ORIGIN }),
      layer("position-updated", {}),
      { ...layer("layer-moved", { rank: "0V" }), layerId: "" }
    ], HEADER);
  });

  test("takes object and template commands with every field they need", () => {
    const [defined, ...others] = templateCommands();
    assert.ok(defined.action === "template-defined");
    assert.deepEqual(others.map(({ action }) => action), ["template-updated", "template-removed"]);
    const { pivot: _pivot, ...template } = defined.template;
    assertVerdicts(kParser, [
      object("object-added", { object: { id: "o1", name: "spawn", ...ORIGIN, visible: true } }),
      object("object-reordered", {
        objectId: "o1",
        targetId: "o2",
        where: "before"
      }),
      defined,
      ...others
    ], [
      object("object-added", { object: { id: "o1" } }),
      object("object-reordered", {
        objectId: "o1",
        targetId: "o2",
        where: "inside"
      }),
      object("object-reordered", { objectId: "o1", where: "after" }),
      { ...defined, template }
    ], HEADER);
  });

  test("takes a chunk size that is a power of two up to 1024, and the current world version", () => {
    const rechunked = { action: "world-rechunked", chunkSize: 1 };
    const replaced = { action: "world-replace", data: EMPTY_WORLD };
    assertVerdicts(kParser, [
      rechunked,
      { ...rechunked, chunkSize: 1024 },
      replaced
    ], [
      ...[0, 20, 2048, "16", undefined].map((chunkSize) => {
        return { ...rechunked, chunkSize };
      }),
      { ...replaced, data: { ...EMPTY_WORLD, version: 1 } },
      { ...replaced, data: { ...EMPTY_WORLD, chunkSize: 20 } }
    ], HEADER);
  });
});
