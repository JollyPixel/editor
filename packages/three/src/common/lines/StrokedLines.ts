// Import Third-party Dependencies
import * as THREE from "three";
import type { LineSegments2 } from "three/addons/lines/webgpu/LineSegments2.js";
import { Line2NodeMaterial } from "three/webgpu";

// Import Internal Dependencies
import {
  PickableLines,
  UnpickableLines
} from "./PickableLines.ts";
import { SegmentsGeometry } from "./SegmentsGeometry.ts";

// CONSTANTS
const kDepthBias = 2;
const kDefaultRenderOrder = 1;

export type LineStrokeDepth = "visible" | "hidden" | "always";

export interface LineStroke {
  color: THREE.ColorRepresentation;
  /**
   * Width in CSS pixels.
   */
  width: number;
  /**
   * Parts to draw: in front of the scene, behind it, or both.
   * @default "visible"
   */
  depth?: LineStrokeDepth;
  /**
   * @default "color"
   */
  writes?: "color" | "depth";
  /**
   * Lets a raycaster hit the stroke.
   * @default false
   */
  pickable?: boolean;
}

export interface StrokedLinesOptions {
  /**
   * Strokes drawn along the same segments, from back to front.
   */
  strokes: Iterable<LineStroke>;
  /**
   * Render order of the first stroke. Each following stroke adds one.
   * @default 1
   */
  renderOrder?: number;
  /**
   * @default true
   */
  fog?: boolean;
}

export class StrokedLines extends THREE.Group {
  readonly strokes: ReadonlyArray<LineSegments2>;

  #geometry = new SegmentsGeometry([]);
  #drawn = new THREE.Group();

  constructor(
    options: StrokedLinesOptions
  ) {
    super();

    const {
      strokes,
      renderOrder = kDefaultRenderOrder,
      fog = true
    } = options;
    this.strokes = Array.from(strokes, (stroke, index) => {
      const Lines = stroke.pickable ? PickableLines : UnpickableLines;
      const lines = new Lines(this.#geometry, strokeMaterial(stroke, fog));
      lines.renderOrder = renderOrder + index;

      return lines;
    });
    this.#drawn.visible = false;
    this.#drawn.add(...this.strokes);
    this.add(this.#drawn);
  }

  drawSegments(
    positions: ArrayLike<number>
  ): void {
    if (!this.#geometry.write(positions)) {
      this.#geometry.dispose();
      this.#geometry = new SegmentsGeometry(positions);
      for (const stroke of this.strokes) {
        stroke.geometry = this.#geometry;
      }
    }
    this.#drawn.visible ||= positions.length > 0;
  }

  override dispose(): void {
    this.#geometry.dispose();
    for (const { material } of this.strokes) {
      material.dispose();
    }
  }
}

function strokeMaterial(
  stroke: LineStroke,
  fog: boolean
): Line2NodeMaterial {
  const {
    color,
    width,
    depth = "visible",
    writes = "color"
  } = stroke;

  return new Line2NodeMaterial({
    color,
    linewidth: width,
    depthFunc: depth === "hidden" ?
      THREE.GreaterDepth :
      THREE.LessEqualDepth,
    depthTest: depth !== "always",
    transparent: depth === "always",
    colorWrite: writes === "color",
    depthWrite: writes === "depth",
    alphaToCoverage: false,
    fog,
    polygonOffset: true,
    polygonOffsetFactor: -kDepthBias,
    polygonOffsetUnits: -kDepthBias
  });
}
