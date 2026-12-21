// Import Internal Dependencies
import { AXIS_DIRECTION } from "../../common/math/axes.ts";
import type { ResolvedRings } from "../appearance.ts";
import { createRingGeometry } from "./geometry.ts";
import {
  GizmoElement,
  type GizmoView
} from "./GizmoElement.ts";
import { GizmoPart } from "./GizmoPart.ts";

// CONSTANTS
const kColor = "#9aa2b1";
const kOpacity = 0.7;
const kTubeScale = 0.6;
const kLayer = -1;

export class SilhouetteRing extends GizmoElement {
  constructor(
    rings: ResolvedRings
  ) {
    super({
      modes: ["rotate"],
      axes: [],
      parts: [
        new GizmoPart({
          geometry: createRingGeometry(
            rings.radius,
            rings.tube * kTubeScale,
            rings
          ),
          color: kColor,
          opacity: kOpacity,
          order: kLayer
        })
      ]
    });

    this.name = "transform-silhouette";
  }

  override face(
    view: GizmoView
  ): boolean {
    this.quaternion.setFromUnitVectors(AXIS_DIRECTION.z, view.eye);

    return true;
  }
}
