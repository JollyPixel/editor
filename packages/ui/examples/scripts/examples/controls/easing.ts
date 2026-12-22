// Import Internal Dependencies
import type { GalleryExample } from "../../types.ts";
import { renderStateMatrix } from "../../stateMatrix.ts";
import { Easing } from "../../../../src/controls/easing/Easing.ts";

export const EASING_EXAMPLE: GalleryExample = {
  render(host) {
    return renderStateMatrix<Easing>(host, {
      create() {
        const field = document.createElement("jolly-easing");
        field.label = "Ease";
        field.description = "Open the editor to change the curve";
        field.value = Easing.Defaults.value;
        field.default = Easing.Defaults.value;

        return field;
      },
      modified(field) {
        field.value = {
          type: "elastic",
          direction: "out",
          amplitude: 1,
          period: 0.3
        };
      },
      liveInput: true
    });
  }
};
