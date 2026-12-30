// Import Third-party Dependencies
import {
  FormRows,
  type SceneComponentKind
} from "@jolly-pixel/asset.scene/contract";
import { POINTS_DEFINITION } from "@jolly-pixel/asset.scene/runtime";
import type { PointsData } from "@jolly-pixel/ecs";

// CONSTANTS
const kRows = new FormRows<PointsData>();

export const POINTS_KIND: SceneComponentKind<PointsData> = {
  definition: POINTS_DEFINITION,
  label: "Points",
  category: "logic",
  form: ({ points }) => [
    kRows.list("points", "Points", {
      itemLabel: "Point",
      seed: () => {
        let index = points.length + 1;
        while (points.some(({ name }) => name === `Point ${index}`)) {
          index++;
        }

        return {
          name: `Point ${index}`,
          position: {
            x: index,
            y: 0,
            z: 0
          }
        };
      },
      rows: ({ name }) => [
        {
          control: "text",
          path: ["name"],
          label: "Name"
        },
        {
          control: "vector",
          path: ["position"],
          label: "Offset",
          point: name
        }
      ]
    })
  ]
};
