// Import Third-party Dependencies
import {
  UVRegion,
  boundingRect,
  type SelectionRect,
  type UVCompoundPart,
  type UVGeometry,
  type UVLayoutData,
  type UVSlot,
  type Vec2
} from "@jolly-pixel/pixel-draw.renderer";

// Import Internal Dependencies
import type {
  BlockNodeJSON,
  BlockShapeJSON,
  Vector3JSON
} from "../types.ts";
import { BlockShape } from "../shape/BlockShape.ts";
import { TextureSpace } from "./TextureSpace.ts";

// CONSTANTS
const kBlockUvSize = 16;
const kLayoutIdentity = {
  id: "layout",
  color: "#000"
};
const kFaceAxes: Readonly<Partial<Record<UVSlot, readonly [keyof Vector3JSON, keyof Vector3JSON]>>> = {
  front: ["x", "y"],
  back: ["x", "y"],
  left: ["z", "y"],
  right: ["z", "y"],
  top: ["x", "z"],
  bottom: ["x", "z"]
};
const kTriangleParts: readonly UVCompoundPart[] = [
  {
    shape: "triangle",
    rect: { x: 0, y: 0, width: 0.5, height: 1 },
    corner: "bottom-right"
  },
  {
    shape: "triangle",
    rect: { x: 0.5, y: 0, width: 0.5, height: 1 },
    corner: "bottom-left"
  }
];

export interface PlacedNet {
  uv: UVLayoutData;
  bounds: SelectionRect;
  /**
   * `true` when no free space was left, so the net overlaps another one.
   */
  shared: boolean;
}

export interface NetPlacement {
  /**
   * The texture size the nets were placed in, grown from the given one.
   */
  textureSize: Vec2;
  nets: PlacedNet[];
}

export class BlockNet {
  static readonly ORIGIN: Readonly<Vec2> = Object.freeze({ x: 0, y: 0 });

  static create(
    origin: Vec2 = BlockNet.ORIGIN,
    shape: BlockShapeJSON = BlockShape.box
  ): UVLayoutData {
    const rect = {
      x: origin.x,
      y: origin.y,
      width: kBlockUvSize,
      height: kBlockUvSize
    };
    const stacked = region({
      state: "stacked",
      rect,
      faces: Object.fromEntries(
        BlockShape.slots(shape).map((slot) => [slot, cellGeometry(shape, slot, rect)])
      )
    });

    return (BlockShape.isRound(shape) ? stacked : stacked.unfold()).toLayout();
  }

  static bounds(
    layout: UVLayoutData
  ): SelectionRect {
    return region(layout).bounds;
  }

  static spaceAround(
    textureSize: Vec2,
    blocks: Iterable<Pick<BlockNodeJSON, "id" | "uv">>,
    exceptId?: string
  ): TextureSpace {
    return new TextureSpace(
      textureSize,
      Array.from(blocks)
        .filter((block) => block.id !== exceptId)
        .map((block) => BlockNet.bounds(block.uv))
    );
  }

  static next(
    space: TextureSpace,
    shape: BlockShapeJSON = BlockShape.box
  ): UVLayoutData {
    const size = BlockNet.bounds(BlockNet.create(BlockNet.ORIGIN, shape));

    return BlockNet.create(space.freeCell(size) ?? BlockNet.ORIGIN, shape);
  }

  static place(
    shapes: readonly BlockShapeJSON[],
    space: TextureSpace,
    maxTextureSize: number
  ): NetPlacement {
    let current = space;
    let nets = BlockNet.#placeNets(shapes, current);
    while (nets.some(({ shared }) => shared)) {
      const grown = current.grown();
      if (Math.max(grown.size.x, grown.size.y) > maxTextureSize) {
        break;
      }
      current = grown;
      nets = BlockNet.#placeNets(shapes, current);
    }

    return {
      textureSize: { ...current.size },
      nets
    };
  }

  static reshaped(
    layout: UVLayoutData,
    from: BlockShapeJSON,
    to: BlockShapeJSON,
    space: TextureSpace
  ): UVLayoutData {
    if (from.type !== to.type) {
      const net = BlockNet.create(BlockNet.bounds(layout), to);
      const origin = relocation(BlockNet.bounds(net), space);

      return origin === null ? net : BlockNet.create(origin, to);
    }

    const slots = BlockShape.slots(to);
    const current = region(layout);
    if (layout.state === "stacked") {
      return current.reslotted(slots, (slot) => cellGeometry(to, slot, layout.rect)).toLayout();
    }

    const kept = slots.filter((slot) => current.slots.includes(slot));
    const anchor = kept.findLast(BlockShape.isSideSlot) ?? kept[0];
    if (anchor === undefined) {
      return BlockNet.next(space, to);
    }

    const cell = boundingRect(current.slotGeometry(anchor));
    let free = space.taking(...kept.map((slot) => boundingRect(current.slotGeometry(slot))));

    return current.reslotted(slots, (slot) => {
      const origin = free.freeCell(cell) ?? cell;
      const placed = { ...cell, x: origin.x, y: origin.y };
      free = free.taking(placed);

      return cellGeometry(to, slot, placed);
    }).toLayout();
  }

  static resized(
    layout: UVLayoutData,
    from: Readonly<Vector3JSON>,
    to: Readonly<Vector3JSON>,
    space: TextureSpace
  ): UVLayoutData {
    const current = region(layout);
    const scaled = current.scaledFaces((slot) => faceScale(slot, from, to));
    if (scaled === current) {
      return layout;
    }

    const { bounds } = scaled;
    const origin = relocation(bounds, space);

    return origin === null ?
      scaled.toLayout() :
      scaled.translated({ x: origin.x - bounds.x, y: origin.y - bounds.y }).toLayout();
  }

  static #placeNets(
    shapes: readonly BlockShapeJSON[],
    space: TextureSpace
  ): PlacedNet[] {
    let free = space;

    return shapes.map((shape) => {
      const size = BlockNet.bounds(BlockNet.create(BlockNet.ORIGIN, shape));
      const origin = free.freeCell(size);
      const uv = BlockNet.create(origin ?? BlockNet.ORIGIN, shape);
      const bounds = BlockNet.bounds(uv);
      free = free.taking(bounds);

      return {
        uv,
        bounds,
        shared: origin === null
      };
    });
  }
}

function region(
  layout: UVLayoutData
): UVRegion {
  return UVRegion.fromLayout(layout, kLayoutIdentity);
}

function relocation(
  bounds: SelectionRect,
  space: TextureSpace
): Vec2 | null {
  return space.isFree(bounds) ? null : space.freeCell(bounds);
}

function cellGeometry(
  shape: BlockShapeJSON,
  slot: UVSlot,
  rect: SelectionRect
): UVGeometry {
  const { x, y, width, height } = rect;

  return BlockShape.isPointed(shape) && BlockShape.isSideSlot(slot) ?
    {
      shape: "compound",
      rect: { x, y, width, height },
      parts: kTriangleParts.map((part) => structuredClone(part))
    } :
    { x, y, width, height };
}

function faceScale(
  slot: UVSlot,
  from: Readonly<Vector3JSON>,
  to: Readonly<Vector3JSON>
): Vec2 {
  if (BlockShape.isSideSlot(slot)) {
    return {
      x: ratio(from.x + from.z, to.x + to.z),
      y: ratio(from.y, to.y)
    };
  }

  const axes = kFaceAxes[slot];

  return axes === undefined ?
    { x: 1, y: 1 } :
    { x: ratio(from[axes[0]], to[axes[0]]), y: ratio(from[axes[1]], to[axes[1]]) };
}

function ratio(
  from: number,
  to: number
): number {
  return from === 0 ? 1 : to / from;
}
