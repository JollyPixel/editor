// Import Third-party Dependencies
import type {
  UVLayoutData,
  Vec2
} from "@jolly-pixel/pixel-draw.renderer";

// Import Internal Dependencies
import { BlockNet } from "#src/model/uv/BlockNet.ts";
import { TextureSpace } from "#src/model/uv/TextureSpace.ts";

export function netSize(
  layout: UVLayoutData
): Vec2 {
  const { width, height } = BlockNet.bounds(layout);

  return { x: width, y: height };
}

export function spaceWith(
  size: Vec2,
  ...layouts: UVLayoutData[]
): TextureSpace {
  return new TextureSpace(size, layouts.map(BlockNet.bounds));
}
