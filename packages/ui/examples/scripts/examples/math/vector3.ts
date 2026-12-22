// Import Internal Dependencies
import type { GalleryExample } from "../../types.ts";
import { renderStateMatrix } from "../../stateMatrix.ts";
import { Vector3 } from "../../../../src/controls/math/Vector3.ts";
import {
  AXIS_STYLE_OPTIONS,
  pickAxisStyle,
  type AxisStyleOptionKey
} from "./axisStyle.ts";

export const VECTOR3_EXAMPLE: GalleryExample<AxisStyleOptionKey> = {
  options: AXIS_STYLE_OPTIONS,
  render(host, options) {
    return renderStateMatrix<Vector3>(host, {
      liveInput: true,
      create() {
        const field = document.createElement("jolly-vector3");
        field.axisStyle = pickAxisStyle(options);
        field.label = "Position";
        field.description = "Drag an axis's edge handle, or type 10*2";
        field.step = 0.1;
        field.value = { x: 0, y: 1, z: 0 };
        field.default = { x: 0, y: 1, z: 0 };

        return field;
      },
      modified(field) {
        field.value = { x: 3, y: 1.5, z: -2 };
      }
    });
  }
};
