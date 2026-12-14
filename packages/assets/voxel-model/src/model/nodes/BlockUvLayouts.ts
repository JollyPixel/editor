// Import Third-party Dependencies
import {
  UVRegion,
  geometryRotation,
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
import { BlockShape } from "./BlockShape.ts";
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

export class BlockUvLayouts {
  static readonly ORIGIN: Readonly<Vec2> = Object.freeze({ x: 0, y: 0 });

  static net(
    origin: Vec2 = BlockUvLayouts.ORIGIN,
    shape: BlockShapeJSON = BlockShape.box
  ): UVLayoutData {
    const rect = {
      x: origin.x,
      y: origin.y,
      width: kBlockUvSize,
      height: kBlockUvSize
    };
    const stacked: UVLayoutData = {
      state: "stacked",
      rect,
      faces: Object.fromEntries(
        BlockShape.slots(shape).map((slot) => [slot, cellGeometry(shape, slot, rect)])
      )
    };

    return BlockShape.isRound(shape) ?
      stacked :
      UVRegion.fromLayout(stacked, kLayoutIdentity).unfold().toLayout();
  }

  static bounds(
    layout: UVLayoutData
  ): SelectionRect {
    return UVRegion.fromLayout(layout, kLayoutIdentity).bounds;
  }

  static without(
    blocks: Iterable<Pick<BlockNodeJSON, "id" | "uv">>,
    id: string
  ): BlockUvLayouts {
    return new BlockUvLayouts(
      Array.from(blocks).filter((block) => block.id !== id).map((block) => block.uv)
    );
  }

  static #placeNets(
    shapes: readonly BlockShapeJSON[],
    space: TextureSpace
  ): PlacedNet[] {
    let free = space;

    return shapes.map((shape) => {
      const size = BlockUvLayouts.bounds(BlockUvLayouts.net(BlockUvLayouts.ORIGIN, shape));
      const origin = free.freeCell(size);
      const uv = BlockUvLayouts.net(origin ?? BlockUvLayouts.ORIGIN, shape);
      const bounds = BlockUvLayouts.bounds(uv);
      free = free.taking(bounds);

      return {
        uv,
        bounds,
        shared: origin === null
      };
    });
  }

  readonly #bounds: readonly SelectionRect[];

  constructor(
    layouts: Iterable<UVLayoutData>
  ) {
    this.#bounds = Array.from(layouts, BlockUvLayouts.bounds);
  }

  get extent(): Vec2 {
    const extent = {
      x: 0,
      y: 0
    };
    for (const bounds of this.#bounds) {
      extent.x = Math.max(extent.x, bounds.x + bounds.width);
      extent.y = Math.max(extent.y, bounds.y + bounds.height);
    }

    return extent;
  }

  nextNet(
    textureSize: Vec2,
    shape: BlockShapeJSON = BlockShape.box
  ): UVLayoutData {
    return BlockUvLayouts.net(this.#freeOrigin(textureSize, shape), shape);
  }

  place(
    shapes: readonly BlockShapeJSON[],
    textureSize: Vec2,
    maxTextureSize: number
  ): NetPlacement {
    let space = this.#space(textureSize);
    let nets = BlockUvLayouts.#placeNets(shapes, space);
    while (nets.some(({ shared }) => shared)) {
      const grown = space.grown();
      if (Math.max(grown.size.x, grown.size.y) > maxTextureSize) {
        break;
      }
      space = grown;
      nets = BlockUvLayouts.#placeNets(shapes, space);
    }

    return {
      textureSize: { ...space.size },
      nets
    };
  }

  reshaped(
    layout: UVLayoutData,
    from: BlockShapeJSON,
    to: BlockShapeJSON,
    textureSize: Vec2
  ): UVLayoutData {
    if (from.type !== to.type) {
      const net = BlockUvLayouts.net(BlockUvLayouts.bounds(layout), to);
      const origin = this.#relocation(BlockUvLayouts.bounds(net), textureSize);

      return origin === null ? net : BlockUvLayouts.net(origin, to);
    }

    return layout.state === "stacked" ?
      restacked(layout, to) :
      this.#unfoldedWithSides(layout, to, textureSize);
  }

  resized(
    layout: UVLayoutData,
    from: Readonly<Vector3JSON>,
    to: Readonly<Vector3JSON>,
    textureSize: Vec2
  ): UVLayoutData {
    if (layout.state === "stacked") {
      return layout;
    }

    const entries = Object.entries(layout.faces);
    const faces = Object.fromEntries(entries.map(
      ([slot, geometry]) => [slot, scaledGeometry(geometry, faceScale(slot, from, to))]
    ));
    const unchanged = entries.every(([slot, geometry]) => {
      const before = boundingRect(geometry);
      const after = boundingRect(faces[slot]);

      return before.width === after.width && before.height === after.height;
    });
    if (unchanged) {
      return layout;
    }

    const scaled = UVRegion.fromLayout({ ...layout, state: "free", faces }, kLayoutIdentity);
    const fitted = layout.state === "unfolded" ? scaled.unfold() : scaled;
    const { bounds } = fitted;
    const origin = this.#relocation(bounds, textureSize);

    return origin === null ?
      fitted.toLayout() :
      fitted.translated({ x: origin.x - bounds.x, y: origin.y - bounds.y }).toLayout();
  }

  #unfoldedWithSides(
    layout: Exclude<UVLayoutData, { state: "stacked"; }>,
    shape: BlockShapeJSON,
    textureSize: Vec2
  ): UVLayoutData {
    const slots = BlockShape.slots(shape);
    const current = layout.faces;
    const kept = slots.filter((slot) => slot in current);
    const anchor = kept.findLast(BlockShape.isSideSlot) ?? kept[0];
    if (anchor === undefined) {
      return this.nextNet(textureSize, shape);
    }

    const cell = boundingRect(current[anchor]);
    let space = this.#space(textureSize).taking(...kept.map((slot) => boundingRect(current[slot])));
    const faces = Object.fromEntries(kept.map((slot) => [slot, current[slot]]));
    for (const slot of slots.filter((each) => !(each in current))) {
      const origin = space.freeCell(cell) ?? cell;
      const placed = { ...cell, x: origin.x, y: origin.y };
      faces[slot] = cellGeometry(shape, slot, placed);
      space = space.taking(placed);
    }

    return {
      ...layout,
      faces,
      ...filterActiveFaces(layout, slots)
    };
  }

  #freeOrigin(
    textureSize: Vec2,
    shape: BlockShapeJSON
  ): Vec2 {
    const net = BlockUvLayouts.bounds(BlockUvLayouts.net(BlockUvLayouts.ORIGIN, shape));

    return this.#space(textureSize).freeCell(net) ?? BlockUvLayouts.ORIGIN;
  }

  #relocation(
    bounds: SelectionRect,
    textureSize: Vec2
  ): Vec2 | null {
    const space = this.#space(textureSize);

    return space.isFree(bounds) ? null : space.freeCell(bounds);
  }

  #space(
    textureSize: Vec2
  ): TextureSpace {
    return new TextureSpace(textureSize, this.#bounds);
  }
}

function restacked(
  layout: Extract<UVLayoutData, { state: "stacked"; }>,
  shape: BlockShapeJSON
): UVLayoutData {
  const slots = BlockShape.slots(shape);
  const { faces = {}, stackedFace, ...rest } = layout;

  return {
    ...rest,
    faces: Object.fromEntries(
      slots.map((slot) => [slot, faces[slot] ?? cellGeometry(shape, slot, layout.rect)])
    ),
    ...filterActiveFaces(layout, slots),
    ...stackedFace !== undefined && slots.includes(stackedFace) ? { stackedFace } : {}
  };
}

function filterActiveFaces(
  layout: UVLayoutData,
  slots: readonly UVSlot[]
): Pick<UVLayoutData, "activeFaces"> {
  if (layout.activeFaces === undefined) {
    return {};
  }

  const current = layout.faces ?? {};

  return {
    activeFaces: [
      ...layout.activeFaces.filter((slot) => slots.includes(slot)),
      ...slots.filter((slot) => !(slot in current))
    ]
  };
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

function scaledGeometry(
  geometry: UVGeometry,
  scale: Vec2
): UVGeometry {
  const rect = boundingRect(geometry);
  const turned = geometryRotation(geometry) % 2 === 1;
  const width = Math.max(1, Math.round(rect.width * (turned ? scale.y : scale.x)));
  const height = Math.max(1, Math.round(rect.height * (turned ? scale.x : scale.y)));

  return "shape" in geometry ?
    {
      ...structuredClone(geometry),
      rect: { ...geometry.rect, width, height }
    } :
    { ...geometry, width, height };
}

function boundingRect(
  geometry: UVGeometry
): SelectionRect {
  const { x, y, width, height } = "rect" in geometry ? geometry.rect : geometry;

  return { x, y, width, height };
}
