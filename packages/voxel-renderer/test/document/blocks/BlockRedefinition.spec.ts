// Import Node.js Dependencies
import { describe, it } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  resolveBlockDefinition,
  type BlockDefinition
} from "../../../src/document/blocks/index.ts";
import {
  classifyBlockRedefinition,
  type BlockRedefinition
} from "../../../src/document/blocks/BlockRedefinition.ts";
import { makeBlockDef } from "../../helpers/blocks.ts";

type Overrides = Partial<BlockDefinition>;

function cube(
  overrides: Overrides = {}
) {
  return resolveBlockDefinition(makeBlockDef(1, "cube", overrides));
}

describe("classifyBlockRedefinition", () => {
  it("reports the widest effect of a change", () => {
    const top = { col: 0, row: 0 };
    const bottom = { col: 1, row: 0 };
    const cases: [name: string, expected: BlockRedefinition, next: Overrides, previous?: Overrides][] = [
      ["identical", "metadata", {}],
      ["name and properties", "metadata", { name: "Granite", properties: { hardness: 3 } }],
      [
        "key order of the faces",
        "metadata",
        { faceTextures: { bottom, top } },
        { faceTextures: { top, bottom } }
      ],
      ["moved tile", "tiles", { name: "Granite", defaultTexture: { col: 3, row: 1, size: 32 } }],
      ["moved face tile", "tiles", { faceTextures: { top: bottom } }, { faceTextures: { top } }],
      ["turned tile", "mesh", { defaultTexture: { ...top, rotation: 1 } }],
      ["relinked tile", "mesh", { defaultTexture: { ...top, blocksetId: "stone" } }],
      ["shape", "occlusion", { shapeId: "slabBottom" }],
      ["alpha mode", "occlusion", { alphaMode: "mask" }],
      ["blend group", "occlusion", { blendGroup: "grass" }]
    ];
    for (const [name, expected, next, previous] of cases) {
      assert.equal(classifyBlockRedefinition(cube(previous), cube(next)), expected, name);
    }
    assert.equal(classifyBlockRedefinition(undefined, cube()), "added");
  });
});
