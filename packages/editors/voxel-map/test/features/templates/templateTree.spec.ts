// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  test
} from "node:test";

// Import Third-party Dependencies
import {
  VoxelTemplate,
  packVoxel
} from "@jolly-pixel/voxel.renderer";

// Import Internal Dependencies
import { templateTreeNodes } from "../../../src/features/templates/templateTree.ts";

describe("templateTreeNodes", () => {
  test("lists renamable templates with their size, draft and the peers in it", () => {
    const bob = {
      color: "#ff0000",
      title: "bob"
    };
    const templates = [["house", 2], ["tower", 1], ["wall", 1]] as const;

    const [house, tower, wall] = templateTreeNodes(
      templates.map(([id, count]) => new VoxelTemplate({
        id,
        name: id.toUpperCase(),
        positions: count === 1 ? [0, 0, 0] : [0, 0, 0, 1, 0, 0],
        voxels: Array.from({ length: count }, () => packVoxel(1, 0))
      })),
      new Map([
        ["tower", []],
        ["wall", [bob]]
      ])
    );

    assert.deepEqual(house, {
      id: "house",
      label: "HOUSE",
      icon: "template",
      detail: "2 voxels",
      renamable: true,
      data: "house"
    });
    assert.equal(tower.detail, "1 voxel · draft");
    assert.equal(tower.badges, undefined);
    assert.equal(wall.detail, "1 voxel · draft");
    assert.deepEqual(wall.badges, [bob]);
  });
});
