// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type { AssetKindDescriptor } from "@jolly-pixel/asset-server";
import {
  DEFAULT_ICON_VIEW_BOX,
  getIcon,
  iconTone,
  iconViewBox
} from "@jolly-pixel/ui";

// Import Internal Dependencies
import { registerKindIcon } from "#src/session/picker/registerKindIcon.ts";

function register(
  icon?: AssetKindDescriptor["icon"]
) {
  return registerKindIcon({
    kind: "voxelmap",
    label: "Voxel map",
    extension: ".voxelmap.json",
    icon
  });
}

describe("registerKindIcon", () => {
  test("registers the icon of a kind under its own name, with its tone and grid", () => {
    for (const [options, tone, viewBox] of [
      [{ tone: "lime" }, "lime", DEFAULT_ICON_VIEW_BOX],
      [{ viewBox: "0 0 64 64" }, null, "0 0 64 64"]
    ] as const) {
      const icon = register({
        svg: "<path d=\"M3 6h18\" />",
        ...options
      });

      assert.ok(icon === "kind:voxelmap");
      assert.notEqual(getIcon(icon), null);
      assert.equal(iconTone(icon), tone);
      assert.equal(iconViewBox(icon), viewBox);
    }
  });

  test("returns no icon for a kind without one, and rejects an unknown tone", () => {
    assert.equal(register(), undefined);
    assert.throws(() => register({ svg: "", tone: "mauve" }), /unknown icon tone "mauve"/);
  });
});
