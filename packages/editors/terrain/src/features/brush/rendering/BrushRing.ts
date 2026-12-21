// Import Third-party Dependencies
import {
  surfaceHeight,
  type TerrainReader
} from "@jolly-pixel/terrain.renderer";
import {
  StrokedLines,
  polylineSegments
} from "@jolly-pixel/three";
import * as THREE from "three";

// CONSTANTS
const kSegments = 96;
const kLift = 0.05;
const kOuterColor = 0x33e0ff;
const kInnerColor = 0xffd166;
const kHaloColor = 0x0b0f14;

export interface BrushRingShape {
  readonly x: number;
  readonly z: number;
  readonly radius: number;
  readonly innerRadius: number | null;
}

export interface BrushRingColors {
  outer?: THREE.ColorRepresentation;
  inner?: THREE.ColorRepresentation;
}

export class BrushRing extends THREE.Group {
  #outer: StrokedLines;
  #inner: StrokedLines;

  constructor(
    colors: BrushRingColors = {}
  ) {
    super();

    this.name = "brush-ring";
    this.#outer = new StrokedLines({
      strokes: [
        { color: kHaloColor, width: 4, depth: "always" },
        { color: colors.outer ?? kOuterColor, width: 2, depth: "always" }
      ],
      renderOrder: 10
    });
    this.#inner = new StrokedLines({
      strokes: [
        { color: colors.inner ?? kInnerColor, width: 1.5, depth: "always" }
      ],
      renderOrder: 11
    });
    this.add(this.#outer, this.#inner);
    this.visible = false;
  }

  draw(
    terrain: TerrainReader,
    shape: BrushRingShape
  ): void {
    this.#outer.drawSegments(ringSegments(terrain, shape, shape.radius));
    this.#inner.drawSegments(
      shape.innerRadius === null ?
        [] :
        ringSegments(terrain, shape, shape.innerRadius)
    );
    this.visible = true;
  }

  override dispose(): void {
    this.#outer.dispose();
    this.#inner.dispose();
    super.dispose();
  }
}

function ringSegments(
  terrain: TerrainReader,
  { x, z }: BrushRingShape,
  radius: number
): number[] {
  const points: THREE.Vector3[] = [];
  for (let segment = 0; segment < kSegments; segment++) {
    const angle = segment / kSegments * Math.PI * 2;
    const pointX = x + Math.cos(angle) * radius;
    const pointZ = z + Math.sin(angle) * radius;
    const height = surfaceHeight(terrain, pointX, pointZ) ?? surfaceHeight(terrain, x, z) ?? 0;
    points.push(new THREE.Vector3(pointX, height + kLift, pointZ));
  }

  return polylineSegments(points, { closed: true });
}
