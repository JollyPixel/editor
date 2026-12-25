// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { PeerMarks } from "@jolly-pixel/ui";
import { MaterialSurface } from "@jolly-pixel/asset.voxel-model/client";

// Import Internal Dependencies
import {
  collectExpandableIds,
  toTreeNodes
} from "#src/features/hierarchy/hierarchyTreeNodes.ts";
import { materialSwatch } from "#src/features/material/materialSwatch.ts";
import type { HierarchyNode } from "#src/model/index.ts";

function node(
  id: string,
  options: Partial<HierarchyNode> = {}
): HierarchyNode {
  const { kind = "block" } = options;

  return {
    id,
    name: id,
    kind,
    shape: kind === "block" ? { type: "box" } : null,
    material: null,
    lock: false,
    children: [],
    ...options
  };
}

describe("toTreeNodes", () => {
  test("gives folders the folder icon, blocks their shape icon, swatch and name warning", () => {
    const glass = {
      kind: "material" as const,
      id: "glass",
      parentId: null,
      name: "Glass",
      surface: MaterialSurface.create({ opacity: 0.4 })
    };
    const limbs = node("limbs", {
      kind: "folder",
      children: [
        node("arm"),
        node("leg", {
          shape: { type: "cone", sides: 4 },
          material: glass,
          lock: true,
          nameClash: "Clash"
        })
      ]
    });

    assert.deepEqual(toTreeNodes([limbs], new PeerMarks(), (id) => id !== "leg"), [{
      id: "limbs",
      label: "limbs",
      renamable: true,
      locked: false,
      icon: "hierarchy-folder",
      visible: true,
      children: [
        {
          id: "arm",
          label: "arm",
          renamable: true,
          locked: false,
          icon: "block",
          swatch: materialSwatch(null),
          visible: true
        },
        {
          id: "leg",
          label: "leg",
          renamable: true,
          locked: true,
          icon: "shape-cone",
          swatch: materialSwatch(glass),
          visible: false,
          warning: "Clash"
        }
      ]
    }]);
  });

  test("stamps up to three peer badges on the matching node, and no visibility on an empty folder", () => {
    const marks = new PeerMarks(["a", "b", "c", "d"].map(
      (clientId) => [{ clientId, displayName: clientId, color: `#${clientId}` }, "arm"] as const
    ));
    const [body, empty] = toTreeNodes(
      [node("body", { children: [node("arm")] }), node("empty", { kind: "folder" })],
      marks,
      () => true
    );

    assert.equal(body.badges, undefined);
    assert.deepEqual(body.children?.[0].badges, [
      { color: "#a", title: "a" },
      { color: "#b", title: "b" },
      { color: "#c", title: "c" }
    ]);
    assert.equal(empty.visible, undefined);
  });
});

test("collectExpandableIds returns every ancestor id, root to leaf, skipping childless nodes", () => {
  const middle = node("middle", { kind: "folder", children: [node("leaf")] });
  const root = node("root", { children: [middle, node("sibling")] });

  assert.deepEqual(
    collectExpandableIds(toTreeNodes([node("alone"), root], new PeerMarks(), () => true)),
    ["root", "middle"]
  );
});
