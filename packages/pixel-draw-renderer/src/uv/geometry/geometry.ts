// Import Internal Dependencies
import type {
  MirrorAxis,
  RotationDirection,
  SelectionRect,
  Vec2
} from "../../types.ts";
import { pointInRect } from "../../utils/math.ts";
import type {
  UVCompoundPart,
  UVGeometry,
  UVNormalizedRect,
  UVQuarterTurn,
  UVRect,
  UVTriangleCorner
} from "./types.ts";

// CONSTANTS
const kQuarterTurns: readonly UVQuarterTurn[] = [0, 1, 2, 3];
const kClockwiseCorners: readonly UVTriangleCorner[] = [
  "top-left",
  "top-right",
  "bottom-right",
  "bottom-left"
];

function copyPart(
  part: UVCompoundPart
): UVCompoundPart {
  return "shape" in part ?
    {
      shape: "triangle",
      corner: part.corner,
      rect: { ...part.rect }
    } :
    { ...part };
}

function cornerContains(
  corner: UVTriangleCorner,
  x: number,
  y: number
): boolean {
  switch (corner) {
    case "top-right":
      return x >= y;
    case "bottom-left":
      return x <= y;
    case "top-left":
      return x + y <= 1;
    default:
      return x + y >= 1;
  }
}

function partContains(
  part: UVCompoundPart,
  x: number,
  y: number
): boolean {
  const rect = "shape" in part ? part.rect : part;
  if (
    x < rect.x ||
    y < rect.y ||
    x > rect.x + rect.width ||
    y > rect.y + rect.height
  ) {
    return false;
  }

  return !("shape" in part) || cornerContains(
    part.corner,
    (x - rect.x) / rect.width,
    (y - rect.y) / rect.height
  );
}

export function isRectGeometry(
  geometry: UVGeometry
): geometry is UVRect {
  return !("shape" in geometry);
}

export function copyRect(
  rect: SelectionRect
): SelectionRect {
  return {
    x: rect.x,
    y: rect.y,
    width: rect.width,
    height: rect.height
  };
}

export function sameRect(
  a: SelectionRect,
  b: SelectionRect
): boolean {
  return a.x === b.x &&
    a.y === b.y &&
    a.width === b.width &&
    a.height === b.height;
}

export function geometryRotation(
  geometry: UVGeometry
): UVQuarterTurn {
  return geometry.rotation ?? 0;
}

export function geometryMirrored(
  geometry: UVGeometry
): boolean {
  return !("shape" in geometry) && geometry.mirrored === true;
}

export function orientedRect(
  rect: SelectionRect,
  rotation: number,
  mirrored: boolean
): UVRect {
  const oriented: UVRect = copyRect(rect);
  const turns = quarterTurn(rotation);
  if (turns !== 0) {
    oriented.rotation = turns;
  }
  if (mirrored) {
    oriented.mirrored = true;
  }

  return oriented;
}

export function orientedLike(
  rect: SelectionRect,
  source: UVGeometry,
  turns = 0
): UVRect {
  return orientedRect(
    rect,
    geometryRotation(source) + turns,
    geometryMirrored(source)
  );
}

export function mirrorRect(
  rect: UVRect,
  axis: MirrorAxis
): UVRect {
  const rotation = geometryRotation(rect);

  return orientedRect(
    rect,
    axis === "horizontal" ? -rotation : 2 - rotation,
    !geometryMirrored(rect)
  );
}

export function sameOrientation(
  a: UVGeometry,
  b: UVGeometry
): boolean {
  return geometryRotation(a) === geometryRotation(b) &&
    geometryMirrored(a) === geometryMirrored(b);
}

export function withRotation(
  geometry: UVGeometry,
  rotation: number
): UVGeometry {
  const { rotation: _previous, ...rest } = geometry;
  const turns = quarterTurn(rotation);

  return turns === 0 ?
    rest :
    {
      ...rest,
      rotation: turns
    };
}

export function copyGeometry(
  geometry: UVGeometry
): UVGeometry {
  if (!("shape" in geometry)) {
    return orientedLike(geometry, geometry);
  }

  const copied: UVGeometry = geometry.shape === "compound" ?
    {
      shape: "compound",
      rect: copyRect(geometry.rect),
      parts: geometry.parts.map(copyPart)
    } :
    {
      shape: "triangle",
      corner: geometry.corner,
      rect: copyRect(geometry.rect)
    };

  return withRotation(copied, geometryRotation(geometry));
}

export function boundingRect(
  geometry: UVGeometry
): SelectionRect {
  return copyRect(
    "shape" in geometry ? geometry.rect : geometry
  );
}

export function geometryAt(
  geometry: UVGeometry,
  rect: SelectionRect
): UVGeometry {
  const copied = copyGeometry(geometry);

  return "shape" in copied ?
    {
      ...copied,
      rect: copyRect(rect)
    } :
    orientedLike(rect, geometry);
}

export function rectKey(
  rect: SelectionRect
): string {
  return `${rect.x},${rect.y},${rect.width},${rect.height}`;
}

export function geometryKey(
  geometry: UVGeometry
): string {
  const rect = rectKey(boundingRect(geometry));

  if (!("shape" in geometry)) {
    return rect;
  }

  const shape = geometry.shape === "compound" ?
    `compound:${JSON.stringify(geometry.parts)}` :
    `triangle:${geometry.corner}`;

  return `${shape}:${rect}`;
}

export function pointInGeometry(
  pos: Vec2,
  geometry: UVGeometry
): boolean {
  const rect = boundingRect(geometry);
  if (!pointInRect(pos, rect)) {
    return false;
  }
  if (!("shape" in geometry)) {
    return true;
  }

  const x = (pos.x - rect.x) / rect.width;
  const y = (pos.y - rect.y) / rect.height;
  if (geometry.shape === "triangle") {
    return cornerContains(geometry.corner, x, y);
  }

  return geometry.parts.some(
    (part) => partContains(part, x, y)
  );
}

export function outlinePoints(
  rect: SelectionRect,
  corner: UVTriangleCorner | null
): Vec2[] {
  const left = rect.x;
  const top = rect.y;
  const right = rect.x + rect.width;
  const bottom = rect.y + rect.height;

  switch (corner) {
    case null:
      return [{ x: left, y: top }, { x: right, y: top }, { x: right, y: bottom }, { x: left, y: bottom }];
    case "top-left":
      return [{ x: left, y: top }, { x: right, y: top }, { x: left, y: bottom }];
    case "top-right":
      return [{ x: left, y: top }, { x: right, y: top }, { x: right, y: bottom }];
    case "bottom-left":
      return [{ x: left, y: top }, { x: left, y: bottom }, { x: right, y: bottom }];
    case "bottom-right":
      return [{ x: right, y: top }, { x: right, y: bottom }, { x: left, y: bottom }];
    default:
      return corner satisfies never;
  }
}

export function visitCoveredPixels(
  geometry: UVGeometry,
  size: Vec2,
  visit: (index: number) => boolean
): boolean {
  const bounds = boundingRect(geometry);
  const minX = Math.max(0, Math.ceil(bounds.x - 0.5));
  const minY = Math.max(0, Math.ceil(bounds.y - 0.5));
  const maxX = Math.min(size.x, Math.ceil(bounds.x + bounds.width - 0.5));
  const maxY = Math.min(size.y, Math.ceil(bounds.y + bounds.height - 0.5));
  const center: Vec2 = { x: 0, y: 0 };
  const isRect = isRectGeometry(geometry);

  for (let y = minY; y < maxY; y++) {
    center.y = y + 0.5;
    for (let x = minX; x < maxX; x++) {
      center.x = x + 0.5;
      if ((isRect || pointInGeometry(center, geometry)) && !visit((y * size.x) + x)) {
        return false;
      }
    }
  }

  return true;
}

export function triangleCorner(
  geometry: UVGeometry
): UVTriangleCorner | null {
  return "shape" in geometry && geometry.shape === "triangle" ?
    geometry.corner :
    null;
}

export function quarterTurn(
  turns: number
): UVQuarterTurn {
  return kQuarterTurns[((turns % 4) + 4) % 4];
}

export function directionQuarterTurns(
  direction: RotationDirection
): UVQuarterTurn {
  return direction === "cw" ? 1 : 3;
}

export function rotateCorner(
  corner: UVTriangleCorner,
  turns: number
): UVTriangleCorner {
  return kClockwiseCorners[
    (kClockwiseCorners.indexOf(corner) + quarterTurn(turns)) % 4
  ];
}

function rotateNormalizedRect(
  rect: UVNormalizedRect,
  turns: UVQuarterTurn
): UVNormalizedRect {
  let { x, y, width, height } = rect;
  for (let turn = 0; turn < turns; turn++) {
    [x, y, width, height] = [1 - (y + height), x, height, width];
  }

  return {
    x,
    y,
    width,
    height
  };
}

function rotatePart(
  part: UVCompoundPart,
  turns: UVQuarterTurn
): UVCompoundPart {
  if (!("shape" in part)) {
    return rotateNormalizedRect(part, turns);
  }

  return {
    shape: "triangle",
    corner: rotateCorner(part.corner, turns),
    rect: rotateNormalizedRect(part.rect, turns)
  };
}

export function rotateRect(
  rect: SelectionRect,
  turns: number
): SelectionRect {
  const swapped = quarterTurn(turns) % 2 === 1;

  return {
    x: rect.x,
    y: rect.y,
    width: swapped ? rect.height : rect.width,
    height: swapped ? rect.width : rect.height
  };
}

export function rotateGeometry(
  geometry: UVGeometry,
  turns: number
): UVGeometry {
  const quarter = quarterTurn(turns);
  if (quarter === 0) {
    return copyGeometry(geometry);
  }

  const rect = rotateRect(boundingRect(geometry), quarter);
  if (!("shape" in geometry)) {
    return orientedLike(rect, geometry, quarter);
  }

  const rotated: UVGeometry = geometry.shape === "compound" ?
    {
      shape: "compound",
      rect,
      parts: geometry.parts.map((part) => rotatePart(part, quarter))
    } :
    {
      shape: "triangle",
      corner: rotateCorner(geometry.corner, quarter),
      rect
    };

  return withRotation(rotated, geometryRotation(geometry) + quarter);
}

export function rotateUv(
  u: number,
  v: number,
  turns: number
): [number, number] {
  switch (quarterTurn(turns)) {
    case 1:
      return [v, 1 - u];
    case 2:
      return [1 - u, 1 - v];
    case 3:
      return [1 - v, u];
    default:
      return [u, v];
  }
}
