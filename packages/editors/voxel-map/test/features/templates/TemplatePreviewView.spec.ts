// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  test
} from "node:test";

// Import Third-party Dependencies
import { VoxelWorld } from "@jolly-pixel/voxel.renderer";

// Import Internal Dependencies
import { resolveTemplatePreview } from "../../../src/features/templates/TemplatePreviewView.ts";
import { createWorld } from "../../helpers/voxels.ts";

describe("resolveTemplatePreview", () => {
  test("shows the selected template, an empty or disabled well, or nothing without templates", () => {
    const { templates } = createWorld({ Draft: { "0,0,0": 1 } });
    const template = templates.createFromLayer("Draft", { name: "House" });
    assert.ok(template);
    const without = new VoxelWorld().templates;

    assert.deepEqual(
      resolveTemplatePreview(templates, template.id, "enabled"),
      {
        kind: "template",
        template
      }
    );
    for (const [list, id, mode, kind] of [
      [templates, null, "enabled", "empty"],
      [templates, "removed", "enabled", "empty"],
      [templates, template.id, "disabled", "disabled"],
      [without, template.id, "enabled", "hidden"],
      [without, null, "disabled", "hidden"]
    ] as const) {
      assert.deepEqual(resolveTemplatePreview(list, id, mode), { kind }, `${id} ${mode}`);
    }
  });
});
