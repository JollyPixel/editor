// Import Third-party Dependencies
import type { UVSlot } from "@jolly-pixel/pixel-draw.renderer";
import { roundTo } from "@jolly-pixel/utils";

// Import Internal Dependencies
import type {
  BlockShapeJSON,
  MirrorAxes,
  Vector3JSON
} from "../types.ts";
import { BlockFlip } from "../nodes/BlockFlip.ts";
import { BlockShape } from "./BlockShape.ts";
import {
  shapeRim,
  type RimPoint
} from "./shapeRim.ts";

export interface ShapeVertexRange {
  readonly start: number;
  readonly count: number;
}

export type ShapeFaceRanges = Readonly<Partial<Record<UVSlot, readonly ShapeVertexRange[]>>>;

export interface ShapeMeshBuffers {
  positions: readonly number[];
  normals: readonly number[];
  uvs: readonly number[];
  indices: readonly number[];
  faces: ShapeFaceRanges;
}

type Triangle = readonly [number, number, number];

interface FaceVertex {
  position: Vector3JSON;
  uv: readonly [number, number];
}

interface BoxSide {
  slot: UVSlot;
  across: keyof Vector3JSON;
  down: keyof Vector3JSON;
  depth: keyof Vector3JSON;
  acrossSign: number;
  downSign: number;
  depthSign: number;
}

// CONSTANTS
const kCentroidDecimals = 6;
const kTop = 0.5;
const kBottom = -0.5;
const kQuad: readonly Triangle[] = [[0, 2, 1], [2, 3, 1]];
const kQuadUvs: readonly (readonly [number, number])[] = [[0, 1], [1, 1], [0, 0], [1, 0]];
const kUp: Vector3JSON = { x: 0, y: 1, z: 0 };
const kDown: Vector3JSON = { x: 0, y: -1, z: 0 };
const kBoxSides: readonly BoxSide[] = [
  { slot: "right", across: "z", down: "y", depth: "x", acrossSign: -1, downSign: -1, depthSign: 1 },
  { slot: "left", across: "z", down: "y", depth: "x", acrossSign: 1, downSign: -1, depthSign: -1 },
  { slot: "top", across: "x", down: "z", depth: "y", acrossSign: 1, downSign: 1, depthSign: 1 },
  { slot: "bottom", across: "x", down: "z", depth: "y", acrossSign: 1, downSign: -1, depthSign: -1 },
  { slot: "front", across: "x", down: "y", depth: "z", acrossSign: 1, downSign: -1, depthSign: 1 },
  { slot: "back", across: "x", down: "y", depth: "z", acrossSign: -1, downSign: -1, depthSign: -1 }
];

export class ShapeMesh implements ShapeMeshBuffers {
  static unit(
    shape: BlockShapeJSON
  ): ShapeMesh {
    switch (shape.type) {
      case "box":
        return boxMesh();
      case "plane":
        return planeMesh();
      case "cylinder":
      case "cone":
        return roundMesh(shape);
      case "torus":
        return torusMesh(shape);
    }
  }

  readonly positions: readonly number[];
  readonly normals: readonly number[];
  readonly uvs: readonly number[];
  readonly indices: readonly number[];
  readonly faces: ShapeFaceRanges;

  constructor(
    buffers: ShapeMeshBuffers
  ) {
    this.positions = Object.freeze([...buffers.positions]);
    this.normals = Object.freeze([...buffers.normals]);
    this.uvs = Object.freeze([...buffers.uvs]);
    this.indices = Object.freeze([...buffers.indices]);
    this.faces = Object.freeze(Object.fromEntries(
      Object.entries(buffers.faces).map(([slot, ranges = []]) => [
        slot,
        Object.freeze(ranges.map((range) => Object.freeze({ ...range })))
      ])
    ));
  }

  centroid(
    size: Readonly<Vector3JSON>,
    flip: Readonly<MirrorAxes> = BlockFlip.none
  ): Vector3JSON {
    const centre = this.#massCentre();

    return {
      x: placed(centre.x * size.x, flip.x),
      y: placed(centre.y * size.y, flip.y),
      z: placed(centre.z * size.z, flip.z)
    };
  }

  #vertex(
    index: number
  ): Vector3JSON {
    return {
      x: this.positions[index * 3],
      y: this.positions[(index * 3) + 1],
      z: this.positions[(index * 3) + 2]
    };
  }

  #massCentre(): Vector3JSON {
    let volume = 0;
    const moment = { x: 0, y: 0, z: 0 };
    for (let triangle = 0; triangle < this.indices.length; triangle += 3) {
      const a = this.#vertex(this.indices[triangle]);
      const b = this.#vertex(this.indices[triangle + 1]);
      const c = this.#vertex(this.indices[triangle + 2]);
      const tetrahedron = dot(a, cross(b, c)) / 6;
      volume += tetrahedron;
      moment.x += tetrahedron * (a.x + b.x + c.x) / 4;
      moment.y += tetrahedron * (a.y + b.y + c.y) / 4;
      moment.z += tetrahedron * (a.z + b.z + c.z) / 4;
    }

    return Math.abs(volume) < Number.EPSILON ?
      this.#boundsCentre() :
      { x: moment.x / volume, y: moment.y / volume, z: moment.z / volume };
  }

  #boundsCentre(): Vector3JSON {
    const vertices = Array.from({ length: this.positions.length / 3 }, (_, index) => this.#vertex(index));

    return {
      x: midpoint(vertices, "x"),
      y: midpoint(vertices, "y"),
      z: midpoint(vertices, "z")
    };
  }
}

class FacetedMesh {
  #positions: number[] = [];
  #normals: number[] = [];
  #uvs: number[] = [];
  #indices: number[] = [];
  #faces: Partial<Record<UVSlot, ShapeVertexRange[]>> = {};

  add(
    slot: UVSlot,
    vertices: readonly FaceVertex[],
    triangles: readonly Triangle[],
    outward: Vector3JSON
  ): void {
    const start = this.#positions.length / 3;
    const [a, b, c] = triangles[0].map((index) => vertices[index].position);
    const facing = normalized(cross(minus(b, a), minus(c, a)));
    const inward = dot(facing, outward) < 0;
    const normal = inward ? { x: -facing.x, y: -facing.y, z: -facing.z } : facing;

    for (const vertex of vertices) {
      this.#positions.push(vertex.position.x, vertex.position.y, vertex.position.z);
      this.#normals.push(normal.x, normal.y, normal.z);
      this.#uvs.push(vertex.uv[0], vertex.uv[1]);
    }
    for (const [i, j, k] of triangles) {
      this.#indices.push(start + i, ...(inward ? [start + k, start + j] : [start + j, start + k]));
    }

    const ranges = this.#faces[slot] ?? [];
    this.#faces[slot] = ranges;
    const last = ranges.at(-1);
    if (last !== undefined && last.start + last.count === start) {
      ranges[ranges.length - 1] = { start: last.start, count: last.count + vertices.length };
    }
    else {
      ranges.push({ start, count: vertices.length });
    }
  }

  build(): ShapeMesh {
    return new ShapeMesh({
      positions: this.#positions,
      normals: this.#normals,
      uvs: this.#uvs,
      indices: this.#indices,
      faces: this.#faces
    });
  }
}

function boxMesh(): ShapeMesh {
  const mesh = new FacetedMesh();
  for (const side of kBoxSides) {
    const corners = kQuadUvs.map(([column, row]) => {
      const position = { x: 0, y: 0, z: 0 };
      position[side.across] = (column - 0.5) * side.acrossSign;
      position[side.down] = (0.5 - row) * side.downSign;
      position[side.depth] = 0.5 * side.depthSign;

      return { position, uv: [column, row] as const };
    });
    const outward = { x: 0, y: 0, z: 0 };
    outward[side.depth] = side.depthSign;
    mesh.add(side.slot, corners, kQuad, outward);
  }

  return mesh.build();
}

function planeMesh(): ShapeMesh {
  const mesh = new FacetedMesh();
  mesh.add("top", [
    { position: { x: -0.5, y: 0, z: -0.5 }, uv: [0, 1] },
    { position: { x: 0.5, y: 0, z: -0.5 }, uv: [1, 1] },
    { position: { x: -0.5, y: 0, z: 0.5 }, uv: [0, 0] },
    { position: { x: 0.5, y: 0, z: 0.5 }, uv: [1, 0] }
  ], kQuad, kUp);

  return mesh.build();
}

function roundMesh(
  shape: Extract<BlockShapeJSON, { type: "cylinder" | "cone"; }>
): ShapeMesh {
  const pointed = BlockShape.isPointed(shape);
  const rim = shapeRim(shape.sides);
  const mesh = new FacetedMesh();

  BlockShape.sideSlots(shape.sides).forEach((slot, index) => {
    const right = rim[index];
    const left = rim[(index + 1) % rim.length];
    const outward = { x: (left.x + right.x) / 2, y: 0, z: (left.y + right.y) / 2 };
    const bottomLeft = { position: { x: left.x, y: kBottom, z: left.y }, uv: [0, 0] as const };
    const bottomRight = { position: { x: right.x, y: kBottom, z: right.y }, uv: [1, 0] as const };

    if (pointed) {
      mesh.add(slot, [
        { position: { x: 0, y: kTop, z: 0 }, uv: [0.5, 1] },
        bottomLeft,
        bottomRight
      ], [[0, 1, 2]], outward);
    }
    else {
      mesh.add(slot, [
        { position: { x: left.x, y: kTop, z: left.y }, uv: [0, 1] },
        { position: { x: right.x, y: kTop, z: right.y }, uv: [1, 1] },
        bottomLeft,
        bottomRight
      ], kQuad, outward);
    }
  });

  const fan = rim.slice(2).map((_, index) => [0, index + 1, index + 2] as const);
  if (BlockShape.slots(shape).includes("top")) {
    mesh.add("top", rim.map((point) => {
      return {
        position: { x: point.x, y: kTop, z: point.y },
        uv: [point.x + 0.5, 0.5 - point.y] as const
      };
    }), fan, kUp);
  }
  mesh.add("bottom", rim.map((point) => {
    return {
      position: { x: point.x, y: kBottom, z: point.y },
      uv: [point.x + 0.5, 0.5 + point.y] as const
    };
  }), fan, kDown);

  return mesh.build();
}

function torusMesh(
  shape: Extract<BlockShapeJSON, { type: "torus"; }>
): ShapeMesh {
  const { sides, ringSides, thickness } = shape;
  const rim = shapeRim(sides);
  const tube = Array.from({ length: ringSides + 1 }, (_, index) => 2 * Math.PI * index / ringSides);
  const tubeRadius = thickness / 2;
  const height = Math.max(...tube.map((angle) => Math.abs(Math.sin(angle))));
  const points = rim.map((outer) => tube.map((angle) => {
    const reach = 1 - tubeRadius + (tubeRadius * Math.cos(angle));

    return { x: outer.x * reach, y: Math.sin(angle) / height / 2, z: outer.y * reach };
  }));

  const mesh = new FacetedMesh();
  BlockShape.sideSlots(sides).forEach((slot, index) => {
    const right = points[index];
    const left = points[(index + 1) % sides];
    const middle = normalizedRim(rim[index], rim[(index + 1) % sides]);
    for (let step = 0; step < ringSides; step++) {
      const angle = (tube[step] + tube[step + 1]) / 2;
      const reach = Math.cos(angle);
      const outward = { x: middle.x * reach, y: Math.sin(angle), z: middle.y * reach };
      const top = 1 - (step / ringSides);
      const bottom = 1 - ((step + 1) / ringSides);
      mesh.add(slot, [
        { position: left[step], uv: [0, top] },
        { position: right[step], uv: [1, top] },
        { position: left[step + 1], uv: [0, bottom] },
        { position: right[step + 1], uv: [1, bottom] }
      ], kQuad, outward);
    }
  });

  return mesh.build();
}

function midpoint(
  vertices: readonly Vector3JSON[],
  axis: keyof Vector3JSON
): number {
  const values = vertices.map((vertex) => vertex[axis]);

  return (Math.min(...values) + Math.max(...values)) / 2;
}

function normalizedRim(
  from: RimPoint,
  to: RimPoint
): RimPoint {
  const x = from.x + to.x;
  const y = from.y + to.y;
  const scale = 1 / (Math.sqrt((x * x) + (y * y)) || 1);

  return { x: x * scale, y: y * scale };
}

function minus(
  left: Vector3JSON,
  right: Vector3JSON
): Vector3JSON {
  return { x: left.x - right.x, y: left.y - right.y, z: left.z - right.z };
}

function cross(
  left: Vector3JSON,
  right: Vector3JSON
): Vector3JSON {
  return {
    x: (left.y * right.z) - (left.z * right.y),
    y: (left.z * right.x) - (left.x * right.z),
    z: (left.x * right.y) - (left.y * right.x)
  };
}

function dot(
  left: Vector3JSON,
  right: Vector3JSON
): number {
  return (left.x * right.x) + (left.y * right.y) + (left.z * right.z);
}

function normalized(
  value: Vector3JSON
): Vector3JSON {
  const scale = 1 / (Math.sqrt(dot(value, value)) || 1);

  return { x: value.x * scale, y: value.y * scale, z: value.z * scale };
}

function placed(
  value: number,
  flipped: boolean
): number {
  return roundTo(flipped ? -value : value, kCentroidDecimals);
}
