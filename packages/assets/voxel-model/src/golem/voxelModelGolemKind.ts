// Import Third-party Dependencies
import {
  golemIntent,
  golemKind
} from "@jolly-pixel/golem.kit";

// Import Internal Dependencies
import { voxelModelEditableKind } from "../network/voxelModelEditableKind.ts";
import {
  addBlocksInputSchema,
  addMaterialsInputSchema,
  resizeBlocksInputSchema
} from "./ModelSpecs.ts";
import { VoxelModelAsset } from "./VoxelModelAsset.ts";

// CONSTANTS
const kGuide = new URL("./guide.md", import.meta.url);

export const VOXEL_MODEL_GOLEM_KIND = golemKind(
  voxelModelEditableKind(),
  VoxelModelAsset,
  {
    guide: kGuide,
    intents: {
      addBlocks: golemIntent({
        description: "Add blocks. Answers the new blocks as { id, name, " +
          "uv, shared }: uv is the rect of the block's faces on the model's " +
          "texture, to paint with that texture's intents; shared is true " +
          "when the texture was full and the faces overlap another block's.",
        input: addBlocksInputSchema,
        run: (model: VoxelModelAsset, input) => model.addBlocks(input)
      }),
      resizeBlocks: golemIntent({
        description: "Resize blocks, by name or id, around their centre. Each " +
          "block's UV faces grow or shrink with it at the same pixels per " +
          "voxel, as when a person resizes it. Answers the blocks as { id, " +
          "name, uv }: uv is the new rect of the block's faces on the model's texture.",
        input: resizeBlocksInputSchema,
        run: (model: VoxelModelAsset, input) => model.resizeBlocks(input)
      }),
      addMaterials: golemIntent({
        description: "Add materials. Blocks take a material by name or id. " +
          "Answers the new materials as { id, name }.",
        input: addMaterialsInputSchema,
        run: (model: VoxelModelAsset, input) => model.addMaterials(input)
      })
    }
  }
);
