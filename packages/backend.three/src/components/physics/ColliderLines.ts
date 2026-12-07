// Import Third-party Dependencies
import * as THREE from "three/webgpu";
import {
  LineSegmentsGeometry
} from "three/addons/lines/LineSegmentsGeometry.js";
import { LineSegments2 } from "three/addons/lines/webgpu/LineSegments2.js";

// CONSTANTS
const kHaloColor = new THREE.Color("#0b0d10");
const kCoreWidth = 2;
const kHaloWidth = 5;
const kHiddenWidth = 1.5;
const kHiddenDimming = 0.6;
const kDepthBias = 2;
const kFirstRenderOrder = 1;
const kHiddenStroke = 0;
const kMaterials = new Map<number, StrokeMaterials>();

interface StrokeOptions {
  color: THREE.ColorRepresentation;
  width: number;
  depthFunc: THREE.DepthModes;
  writes: "color" | "depth";
}

type StrokeMaterials = readonly THREE.Line2NodeMaterial[];

export class ColliderLines extends THREE.Group {
  #geometry = new LineSegmentsGeometry();
  readonly #strokes: readonly LineSegments2[];
  #drawn = false;
  #seeThrough = false;

  constructor(
    color: number
  ) {
    super();

    this.#strokes = strokeMaterials(color).map((material, index) => {
      const stroke = new UnpickableLines(this.#geometry, material);
      stroke.renderOrder = kFirstRenderOrder + index;
      stroke.visible = false;

      return stroke;
    });
    this.add(...this.#strokes);
  }

  get seeThrough(): boolean {
    return this.#seeThrough;
  }

  set seeThrough(
    value: boolean
  ) {
    this.#seeThrough = value;
    this.#showStrokes();
  }

  redraw(
    points: readonly number[]
  ): void {
    this.#geometry.dispose();
    this.#geometry = new LineSegmentsGeometry().setPositions([...points]);
    for (const stroke of this.#strokes) {
      stroke.geometry = this.#geometry;
    }
    this.#drawn = points.length > 0;
    this.#showStrokes();
  }

  override dispose(): void {
    this.#geometry.dispose();
  }

  #showStrokes(): void {
    for (const [index, stroke] of this.#strokes.entries()) {
      stroke.visible = this.#drawn &&
        (index !== kHiddenStroke || this.#seeThrough);
    }
  }
}

class UnpickableLines extends LineSegments2 {
  override raycast(): void {
    return;
  }
}

function strokeMaterials(
  color: number
): StrokeMaterials {
  let materials = kMaterials.get(color);
  if (materials === undefined) {
    materials = [
      strokeMaterial({
        color: new THREE.Color(color).lerp(kHaloColor, kHiddenDimming),
        width: kHiddenWidth,
        depthFunc: THREE.GreaterDepth,
        writes: "color"
      }),
      strokeMaterial({
        color: kHaloColor,
        width: kHaloWidth,
        depthFunc: THREE.LessEqualDepth,
        writes: "color"
      }),
      strokeMaterial({
        color,
        width: kCoreWidth,
        depthFunc: THREE.LessEqualDepth,
        writes: "color"
      }),
      strokeMaterial({
        color: kHaloColor,
        width: kHaloWidth,
        depthFunc: THREE.LessEqualDepth,
        writes: "depth"
      })
    ];
    kMaterials.set(color, materials);
  }

  return materials;
}

function strokeMaterial(
  options: StrokeOptions
): THREE.Line2NodeMaterial {
  return new THREE.Line2NodeMaterial({
    color: options.color,
    linewidth: options.width,
    depthFunc: options.depthFunc,
    colorWrite: options.writes === "color",
    depthWrite: options.writes === "depth",
    alphaToCoverage: false,
    fog: false,
    polygonOffset: true,
    polygonOffsetFactor: -kDepthBias,
    polygonOffsetUnits: -kDepthBias
  });
}
