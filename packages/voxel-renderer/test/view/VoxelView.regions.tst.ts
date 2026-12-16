// Import Third-party Dependencies
import { expect, test } from "tstyche";

// Import Internal Dependencies
import type {
  RegionLayout,
  VoxelRenderingOptions
} from "../../src/index.ts";

test("a view takes an explicit region layout, never the project's", () => {
  expect<VoxelRenderingOptions>().type.toBeAssignableFrom({ regions: "xy" } as const);
  expect<RegionLayout>().type.not.toBeAssignableFrom("project");
});
