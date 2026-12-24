// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type { KindOptionField } from "@jolly-pixel/server";

// Import Internal Dependencies
import { KindOptionsDraft } from "../../src/project/KindOptionsDraft.ts";

// CONSTANTS
const kVoxelMap = "@jolly-pixel/asset.voxel-map";
const kChunkSize: KindOptionField = {
  type: "number",
  path: ["voxelmap", "chunkSize"],
  label: "Chunk size"
};

function createDraft(
  packages: Record<string, Record<string, unknown>>
): KindOptionsDraft {
  return KindOptionsDraft.from(Object.entries(packages).map(([name, options]) => {
    return {
      name,
      options,
      sections: []
    };
  }));
}

describe("KindOptionsDraft", () => {
  test("writes a field at its path and keeps the other options and packages", () => {
    const tileSize: KindOptionField = {
      type: "number",
      path: ["blockset", "tileSize"],
      label: "Tile size"
    };
    const snapshot = { delay: 5_000 };
    const sound = { rate: 44_100 };
    const draft = createDraft({
      [kVoxelMap]: {
        voxelmap: { chunkSize: 16, snapshot }
      },
      "@acme/asset.sound": sound
    });

    const edited = draft
      .with(kVoxelMap, tileSize, 32)
      .with(kVoxelMap, kChunkSize, 32);

    assert.equal(draft.value(kVoxelMap, tileSize), undefined);
    assert.equal(draft.value(kVoxelMap, kChunkSize), 16);
    assert.equal(edited.value(kVoxelMap, kChunkSize), 32);
    assert.deepEqual(edited.toJSON(), {
      [kVoxelMap]: {
        voxelmap: { chunkSize: 32, snapshot },
        blockset: { tileSize: 32 }
      },
      "@acme/asset.sound": sound
    });
  });

  test("reads a field only when its value has the field's type, and writes the picked one", () => {
    const cases: Array<[KindOptionField, stored: unknown, picked: string | { x: number; y: number; }]> = [
      [{
        type: "choice",
        path: ["regions"],
        label: "Rendering regions",
        options: [
          {
            value: "xy",
            label: "Center X and Y"
          }
        ]
      }, 2, "xy"],
      [{
        type: "vector2",
        path: ["defaultSize"],
        label: "Default size",
        default: { x: 32, y: 32 }
      }, { x: 128 }, { x: 64, y: 32 }]
    ];

    for (const [field, stored, picked] of cases) {
      const [key] = field.path;
      const draft = createDraft({
        [kVoxelMap]: { [key]: stored }
      });
      const edited = draft.with(kVoxelMap, field, picked);

      assert.equal(draft.value(kVoxelMap, field), undefined, key);
      assert.deepEqual(edited.value(kVoxelMap, field), picked, key);
      assert.deepEqual(edited.toJSON(), {
        [kVoxelMap]: { [key]: picked }
      });
    }
  });
});
