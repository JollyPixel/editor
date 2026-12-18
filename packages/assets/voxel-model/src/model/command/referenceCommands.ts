// Import Internal Dependencies
import {
  nothingBefore,
  type ModelCommandSpecs
} from "./ModelCommandSpec.ts";

export const REFERENCE_COMMANDS: ModelCommandSpecs<"reference-image-changed"> = {
  "reference-image-changed": {
    accepts: () => true,
    apply: (stores, { image }) => {
      stores.reference.load(image);
    },
    before: nothingBefore,
    writes: () => [{ kind: "reference-image" }],
    invert: (tree) => [{
      action: "reference-image-changed",
      image: tree.referenceImage
    }],
    label: ({ image }) => `${image === null ? "Remove" : "Change"} reference image`
  }
};
