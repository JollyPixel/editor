// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import { fadeMaterial } from "./fadeMaterial.ts";
import { StrokedLines } from "./StrokedLines.ts";

// CONSTANTS
const kHaloColor = new THREE.Color("#0b0d10");
const kCoreWidth = 2;
const kHaloWidth = 5;
const kHiddenWidth = 1.5;
const kHiddenDimming = 0.6;

export interface HaloLinesOptions {
  /**
   * @default true
   */
  fog?: boolean;
  /**
   * Lets a raycaster hit the lines.
   * @default true
   */
  pickable?: boolean;
  /**
   * Draws the parts behind the scene, dimmed.
   * @default true
   */
  seeThrough?: boolean;
}

export class HaloLines extends StrokedLines {
  constructor(
    color: THREE.ColorRepresentation,
    options: HaloLinesOptions = {}
  ) {
    const {
      fog = true,
      pickable = true,
      seeThrough = true
    } = options;

    super({
      strokes: [
        {
          color: dimmed(color),
          width: kHiddenWidth,
          depth: "hidden"
        },
        {
          color: kHaloColor,
          width: kHaloWidth
        },
        {
          color,
          width: kCoreWidth,
          pickable
        },
        {
          color: kHaloColor,
          width: kHaloWidth,
          writes: "depth"
        }
      ],
      fog
    });
    this.seeThrough = seeThrough;
  }

  get seeThrough(): boolean {
    return this.strokes[0].visible;
  }

  set seeThrough(
    seeThrough: boolean
  ) {
    this.strokes[0].visible = seeThrough;
  }

  paint(
    color: THREE.ColorRepresentation
  ): void {
    const [hidden, , core] = this.strokes;
    core.material.color.set(color);
    hidden.material.color.copy(dimmed(color));
  }

  fade(
    opacity: number
  ): void {
    for (const { material } of this.strokes) {
      if (material.colorWrite) {
        fadeMaterial(material, opacity);
      }
    }
  }
}

function dimmed(
  color: THREE.ColorRepresentation
): THREE.Color {
  return new THREE.Color(color).lerp(kHaloColor, kHiddenDimming);
}
