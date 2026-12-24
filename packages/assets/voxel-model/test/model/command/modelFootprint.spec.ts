// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  modelValueKey,
  type ModelValueRef
} from "#src/model/command/ModelValueRef.ts";
import { modelFootprint } from "#src/model/command/modelCommands.ts";
import type { VoxelModelCommand } from "#src/model/types.ts";
import {
  blockAdded,
  materialAdded,
  materialFolderAdded,
  TRANSFORM,
  UV,
  WALK
} from "../../helpers/commands.ts";

function keys(
  refs: readonly ModelValueRef[] | null
): string[] | null {
  return refs?.map(modelValueKey) ?? null;
}

test("modelFootprint names the values each command writes", () => {
  const n = { id: "n" };
  const flipAxes = { x: true, y: false, z: false };
  const transformed = { action: "node-transformed", ...n, transform: TRANSFORM } as const;
  const cases: [command: VoxelModelCommand, node: string | null, writes: string[]][] = [
    [transformed, "n", ["transform:n"]],
    [{ ...transformed, flipAxes }, "n", ["transform:n", "flip:n"]],
    [{ ...transformed, uv: UV }, "n", ["transform:n", "uv:n"]],
    [{ action: "node-renamed", ...n, name: "X" }, "n", ["name:n"]],
    [{ action: "node-uv-changed", ...n, uv: UV }, "n", ["uv:n"]],
    [{ action: "node-shape-changed", ...n, shape: { type: "plane" }, uv: UV }, "n", ["shape:n", "uv:n"]],
    [{ action: "node-material-changed", ...n, materialId: null }, "n", ["material:n"]],
    [{ action: "node-lock-changed", ...n, locked: true }, "n", ["lock:n"]],
    [{ action: "material-renamed", ...n, name: "Glass" }, null, ["material-name:n"]],
    [
      { action: "material-changed", ...n, surface: { roughness: 0.2, opacity: 0.5 } },
      null,
      ["material-surface:n:opacity", "material-surface:n:roughness"]
    ],
    [{ action: "animation-set-owned", ...n, own: true }, null, ["animation-own:n"]],
    [
      { action: "animation-binding-changed", ...n, path: "Body/Arm", target: null },
      null,
      ["animation-binding:n:body/arm"]
    ],
    [{ action: "animation-binding-cleared", ...n, path: "Body" }, null, ["animation-binding:n:body"]],
    [{ action: "reference-image-changed", image: null }, null, ["reference-image"]]
  ];
  for (const [command, node, writes] of cases) {
    const footprint = modelFootprint(command);

    assert.equal(footprint.node, node, command.action);
    assert.deepEqual([keys(footprint.writes), keys(footprint.conflicts)], [writes, writes], command.action);
  }
});

test("modelFootprint names only what a structural command conflicts with, its writes being unbounded", () => {
  const n = { id: "n" };
  const transforms = ["a", "b"].map((id) => {
    return { id, transform: TRANSFORM };
  });
  const cases: [command: VoxelModelCommand, node: string | null, conflicts: string[]][] = [
    [blockAdded("n"), "n", []],
    [
      { action: "node-moved", ...n, parentId: null, transforms },
      "n",
      ["parent:n", "transform:a", "transform:b"]
    ],
    [
      { action: "node-removed", ...n },
      "n",
      ["name:n", "parent:n", "transform:n", "flip:n", "uv:n", "shape:n", "material:n", "lock:n"]
    ],
    [materialAdded("n"), null, []],
    [materialFolderAdded("n"), null, []],
    [{ action: "material-moved", ...n, parentId: "metals" }, null, ["material-parent:n"]],
    [
      { action: "material-removed", ...n },
      null,
      [
        "material-name:n",
        "material-parent:n",
        ...["color", "opacity", "roughness", "metalness", "emissive", "emissiveIntensity"]
          .map((field) => `material-surface:n:${field}`)
      ]
    ],
    [{ action: "animation-set-linked", link: WALK }, null, []],
    [{ action: "animation-set-unlinked", ...n }, null, []]
  ];
  for (const [command, node, conflicts] of cases) {
    const footprint = modelFootprint(command);

    assert.equal(footprint.node, node, command.action);
    assert.equal(footprint.writes, null, command.action);
    assert.deepEqual(keys(footprint.conflicts), conflicts, command.action);
  }
});
