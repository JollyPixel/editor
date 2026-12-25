// Import Third-party Dependencies
import {
  PixelDocument,
  type PixelCommand
} from "@jolly-pixel/pixel-draw.renderer";
import type {
  ModelChange,
  UVLayoutData
} from "@jolly-pixel/asset.voxel-model/client";

// Import Internal Dependencies
import { blockRegionId } from "#src/features/texture/blockRegionId.ts";
import { BlockTextures } from "#src/features/texture/BlockTextures.ts";
import type { ModelBlock } from "#src/scene/blocks/index.ts";
import { createModelFixture } from "../../fixtures/model.ts";
import { modelAccess } from "../../fixtures/modelAccess.ts";

// CONSTANTS
export const TEXTURE_SIZE = { x: 256, y: 256 };

export function stackedAt(
  x: number,
  y = 0
): UVLayoutData {
  return {
    state: "stacked",
    rect: { x, y, width: 16, height: 16 }
  };
}

export function readUv(
  block: ModelBlock | undefined,
  index = 1
): [x: number, y: number] {
  const attribute = block?.mesh.geometry.getAttribute("uv");

  return [
    (attribute?.getX(index) ?? NaN) * TEXTURE_SIZE.x,
    (1 - (attribute?.getY(index) ?? NaN)) * TEXTURE_SIZE.y
  ];
}

export function createTextureHarness() {
  const model = createModelFixture();
  const pixels = new PixelDocument({ size: TEXTURE_SIZE });
  const pixelEvents: PixelCommand[] = [];
  pixels.on("command", (command) => pixelEvents.push(command));
  const frames = { requested: 0 };
  const access = modelAccess();
  const early = model.addBlock({ uv: stackedAt(0) });
  const textures = new BlockTextures({
    ...model,
    pixels,
    access,
    requestFrame: () => frames.requested++
  });
  const changes: ModelChange[] = [];
  model.document.on("change", (change) => changes.push(change));

  return {
    ...model,
    access,
    pixels,
    pixelEvents,
    uv: pixels.uv,
    early,
    regionId: blockRegionId(early.uuid),
    textures,
    changes,
    frames,
    actions: () => changes.map(({ command }) => command.action),
    storedUv: (block: ModelBlock) => model.document.tree.nodes.block(block.uuid)?.uv,
    front: ({ uuid }: Pick<ModelBlock, "uuid">) => pixels.uv.get(blockRegionId(uuid))?.slotGeometry("front")
  };
}
