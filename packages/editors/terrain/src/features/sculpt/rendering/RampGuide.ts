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

// Import Internal Dependencies
import type { StrokeSegment } from "../../brush/model/BrushToolHandler.ts";

// CONSTANTS
const kSegments = 48;
const kLift = 0.05;
const kCentreColor = 0xffd166;
const kEdgeColor = 0x33e0ff;
const kHaloColor = 0x0b0f14;

export class RampGuide extends THREE.Group {
  #centre = new StrokedLines({
    strokes: [
      { color: kHaloColor, width: 4, depth: "always" },
      { color: kCentreColor, width: 2, depth: "always" }
    ],
    renderOrder: 10
  });
  #edges = new StrokedLines({
    strokes: [
      { color: kEdgeColor, width: 1.5, depth: "always" }
    ],
    renderOrder: 11
  });
  #drawn = "";

  constructor() {
    super();

    this.name = "ramp-guide";
    this.add(this.#centre, this.#edges);
    this.visible = false;
  }

  show(
    terrain: TerrainReader,
    { from, to }: StrokeSegment,
    radius: number
  ): boolean {
    const key = `${from.x},${from.z},${to.x},${to.z},${radius}`;
    if (this.visible && key === this.#drawn) {
      return false;
    }

    const length = Math.hypot(to.x - from.x, to.z - from.z);
    const side = length === 0 ?
      { x: 0, z: 0 } :
      { x: -(to.z - from.z) / length, z: (to.x - from.x) / length };
    this.#centre.drawSegments(trackSegments(terrain, from, to, 0, side));
    this.#edges.drawSegments([
      ...trackSegments(terrain, from, to, radius, side),
      ...trackSegments(terrain, from, to, -radius, side)
    ]);
    this.#drawn = key;
    this.visible = true;

    return true;
  }

  hide(): boolean {
    if (!this.visible) {
      return false;
    }

    this.visible = false;

    return true;
  }

  terrainChanged(): void {
    this.#drawn = "";
  }

  override dispose(): void {
    this.#centre.dispose();
    this.#edges.dispose();
    super.dispose();
  }
}

function trackSegments(
  terrain: TerrainReader,
  from: StrokeSegment["from"],
  to: StrokeSegment["to"],
  offset: number,
  side: { x: number; z: number; }
): number[] {
  const points: THREE.Vector3[] = [];
  for (let segment = 0; segment <= kSegments; segment++) {
    const t = segment / kSegments;
    const x = from.x + (to.x - from.x) * t + side.x * offset;
    const z = from.z + (to.z - from.z) * t + side.z * offset;
    points.push(new THREE.Vector3(x, (surfaceHeight(terrain, x, z) ?? 0) + kLift, z));
  }

  return polylineSegments(points);
}
