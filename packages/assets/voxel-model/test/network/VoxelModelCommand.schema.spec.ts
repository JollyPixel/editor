// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { MessageParser } from "@jolly-pixel/network";

// Import Internal Dependencies
import { VOXEL_MODEL_CAPABILITIES } from "#src/asset/capabilities.ts";
import { MaterialSurface } from "#src/model/materials/MaterialSurface.ts";
import { voxelModelCommandProtocol } from "#src/network/voxelModelCommandProtocol.ts";
import {
  blockAdded,
  blockNode,
  folderAdded,
  folderNode,
  materialAdded,
  materialFolderAdded,
  REFERENCE_IMAGE,
  TRANSFORM,
  UV,
  WALK
} from "../helpers/commands.ts";

// CONSTANTS
const kHeader = {
  clientId: "client-A",
  seq: 1,
  timestamp: 1000
};
const kParser = new MessageParser(voxelModelCommandProtocol);
const kNode = { id: "node-1" };
const kMaterial = { id: "material-1" };
const kMove = { action: "node-moved", ...kNode, parentId: null, transforms: [] };
const kTransform = { action: "node-transformed", ...kNode, transform: TRANSFORM };
const kBinding = { action: "animation-binding-changed", id: "walk", path: "Arm", target: null };
const kTorus = { type: "torus", sides: 8, ringSides: 6, thickness: 0.35 };

function shaped(
  shape: object
): object {
  return { action: "node-shape-changed", ...kNode, shape, uv: UV };
}

function resurfaced(
  surface: object
): object {
  return { action: "material-changed", ...kMaterial, surface };
}

function pictured(
  fields: object
): object {
  return { action: "reference-image-changed", image: { ...REFERENCE_IMAGE, ...fields } };
}

function assertVerdicts(
  accepted: readonly object[],
  rejected: readonly object[]
): void {
  for (const [commands, verdict] of [[accepted, true], [rejected, false]] as const) {
    for (const command of commands) {
      assert.equal(kParser.parse({ ...kHeader, ...command }).ok, verdict, JSON.stringify(command));
    }
  }
}

describe("voxelModelCommandProtocol", () => {
  test("parses every command to its action, and only with a network header", () => {
    const commands = [
      { ...blockAdded("node-1"), beforeId: "node-2" },
      { action: "node-removed", ...kNode },
      { action: "node-renamed", ...kNode, name: "Renamed" },
      { ...kMove, parentId: "node-2", transforms: [{ ...kNode, transform: TRANSFORM }], beforeId: "node-3" },
      kTransform,
      { action: "node-uv-changed", ...kNode, uv: UV },
      shaped({ type: "plane" }),
      { action: "node-material-changed", ...kNode, materialId: "material-1" },
      { action: "node-lock-changed", ...kNode, locked: true },
      { ...materialAdded("material-1", "folder-1"), beforeId: "material-2" },
      materialFolderAdded("folder-1"),
      { action: "material-moved", ...kMaterial, parentId: null, beforeId: "folder-1" },
      { action: "material-removed", ...kMaterial },
      { action: "material-renamed", ...kMaterial, name: "Glass" },
      resurfaced(MaterialSurface.create()),
      { action: "animation-set-linked", link: { ...WALK, bindings: [{ path: "Arm", target: null }] } },
      { action: "animation-set-unlinked", id: "walk" },
      { action: "animation-set-owned", id: "walk", own: false },
      { ...kBinding, target: "Body/Hand" },
      { action: "animation-binding-cleared", id: "walk", path: "Arm" },
      pictured({})
    ] as { action: string; }[];
    const actions = commands.map(({ action }) => action);

    assert.deepEqual(voxelModelCommandProtocol.events, actions);
    assert.deepEqual(VOXEL_MODEL_CAPABILITIES.flatMap(({ events }) => events).sort(), actions.sort());
    for (const command of commands) {
      const parsed = kParser.parse({ ...kHeader, ...command });
      assert.ok(parsed.ok, command.action);
      assert.equal(parsed.val.event, command.action);
      assert.deepEqual(parsed.val.message, { ...kHeader, ...command });
      assert.equal(kParser.parse(command).ok, false, command.action);
    }
  });

  test("takes well-formed nodes, told apart by kind", () => {
    const { uv: _uv, ...unmapped } = blockNode("b");
    assertVerdicts([
      folderAdded("f"),
      { action: "node-added", node: { ...folderNode("f"), locked: true } }
    ], [
      { action: "node-added", node: { ...folderNode("f"), kind: "group" } },
      { action: "node-added", node: { ...folderNode("b"), kind: "block" } },
      { action: "node-added", node: unmapped },
      { action: "node-added", node: { ...unmapped, uv: { state: "stacked" } } },
      { action: "node-exploded", ...kNode },
      { action: "node-removed" },
      { action: "node-removed", id: 42 },
      { action: "node-moved", ...kNode, parentId: null },
      { ...kMove, parentId: 42 },
      { action: "node-material-changed", ...kNode },
      { action: "node-uv-changed", ...kNode },
      { action: "node-uv-changed", ...kNode, uv: { state: "unfolded" } }
    ]);
    assertVerdicts([kMove, { action: "node-material-changed", ...kNode, materialId: null }], []);
  });

  test("takes a transform with an optional flip and UV layout", () => {
    assertVerdicts([
      { ...kTransform, uv: UV },
      { ...kTransform, flipAxes: { x: true, y: false, z: true } }
    ], [
      { ...kTransform, uv: { state: "stacked" } },
      { ...kTransform, flipAxes: { x: true, y: false } }
    ]);
  });

  test("takes only the parameters a shape has, within their ranges", () => {
    assertVerdicts([
      shaped({ type: "cone", sides: 3 }),
      shaped({ type: "cylinder", sides: 32 }),
      shaped(kTorus),
      shaped({ ...kTorus, ringSides: 3, thickness: 0.05 }),
      shaped({ ...kTorus, ringSides: 32, thickness: 0.95 })
    ], [
      { ...shaped({ type: "plane" }), uv: undefined },
      shaped({ type: "blob" }),
      shaped({ type: "plane", sides: 4 }),
      shaped({ type: "box", sides: 4 }),
      shaped({ type: "cone" }),
      shaped({ type: "cone", sides: 4.5 }),
      shaped({ type: "cylinder", sides: 2 }),
      shaped({ type: "cylinder", sides: 33 }),
      shaped({ type: "cylinder", sides: 8, thickness: 0.5 }),
      shaped({ type: "torus", sides: 8 }),
      shaped({ ...kTorus, ringSides: 2 }),
      shaped({ ...kTorus, ringSides: 33 }),
      shaped({ ...kTorus, thickness: 0.96 }),
      shaped({ ...kTorus, thickness: 0.04 })
    ]);
  });

  test("takes surfaces of one valid field or more, and removals that keep a folder's contents", () => {
    const removal = { action: "material-removed", ...kMaterial };
    assertVerdicts([
      resurfaced({ roughness: 0.2 }),
      { ...removal, keepContents: true }
    ], [
      resurfaced({}),
      resurfaced({ shine: 1 }),
      resurfaced({ opacity: 1.5 }),
      resurfaced({ color: "red" }),
      { ...removal, keepContents: "yes" }
    ]);
  });

  test("takes track bindings with a path, to a named target or none", () => {
    assertVerdicts([kBinding], [
      { ...kBinding, path: "" },
      { ...kBinding, target: "" },
      { ...kBinding, target: undefined },
      { action: "animation-binding-cleared", id: "walk", path: "" },
      { action: "animation-set-linked", link: { ...WALK, bindings: [{ path: "", target: null }] } }
    ]);
  });

  test("takes a reference image within its limits, or null to remove it", () => {
    assertVerdicts([
      { action: "reference-image-changed", image: null },
      pictured({ height: 1, x: -200, opacity: 0.05 }),
      pictured({ height: 400, y: 200, opacity: 1 })
    ], [
      { action: "reference-image-changed" },
      pictured({ height: 0 }),
      pictured({ height: 401 }),
      pictured({ opacity: 0 }),
      pictured({ opacity: 1.1 }),
      pictured({ x: 1000 }),
      pictured({ y: -201 })
    ]);
  });
});
