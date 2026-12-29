// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type { SceneComponentPackage } from "@jolly-pixel/asset.scene/contract";

// Import Internal Dependencies
import { PreviewKinds } from "../../../src/preview/page/PreviewKinds.ts";

function component(
  type: string,
  slots: Record<string, string>,
  optionalAssets: string[] = []
) {
  return {
    definition: {
      type,
      assets: Object.fromEntries(
        Object.entries(slots).map(([name, value]) => [name, { kind: { value } }])
      )
    },
    optionalAssets
  };
}

describe("PreviewKinds", () => {
  test("shows a kind that has an asset source with the component whose one required slot takes it", () => {
    const kinds = new PreviewKinds([
      {
        name: "@jolly-pixel/editor.voxel",
        module: {
          SCENE_COMPONENTS: {
            components: [
              component("VoxelModel", { model: "voxelmodel" }),
              component("Model", { model: "model", shader: "shader" }, ["shader"]),
              component("Prop", { map: "voxelmap", font: "font" }),
              component("Sound", { sound: "sound" })
            ],
            assets: ["voxelmodel", "model", "voxelmap"].map((kind) => {
              return {
                descriptor: { kind }
              };
            })
          } as unknown as SceneComponentPackage
        }
      }
    ]);

    for (const [kind, type] of [["voxelmodel", "VoxelModel"], ["model", "Model"]]) {
      const preview = kinds.find(kind);

      assert.equal(preview?.component.definition.type, type);
      assert.equal(preview.slot, "model");
      assert.equal(preview.source.descriptor.kind, kind);
    }
    for (const kind of ["voxelmap", "font", "sound"]) {
      assert.equal(kinds.find(kind), undefined, kind);
    }
  });
});
