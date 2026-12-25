// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  test
} from "node:test";

// Import Third-party Dependencies
import { Preferences } from "@jolly-pixel/preferences";
import { VoxelDocument } from "@jolly-pixel/voxel.renderer";
import { Emitter } from "@openally/emitt";

// Import Internal Dependencies
import type { VoxelMapEditing } from "../../../../src/editing/VoxelMapEditing.ts";
import { EditorState } from "../../../../src/state/index.ts";
import { createBlock } from "../../../helpers/blockSources.ts";
import { createEditorMap } from "../../../helpers/editorMap.ts";
import { mapAccess } from "../../../helpers/mapAccess.ts";
import {
  BRUSH_NO_BLOCK_REASON,
  BRUSH_NO_LAYER_REASON,
  BRUSH_SUSPENDED_REASON,
  BRUSH_VIEW_ONLY_REASON,
  PaintAvailability,
  type PaintConditions
} from "../../../../src/features/painting/toolbar/PaintAvailability.ts";
import { MAP_CAPABILITY_TABLE } from "../../../../src/access/MapAccess.ts";

// CONSTANTS
const kObjectLayer = {
  voxelLayer: null,
  lastVoxelLayer: "Roof"
};
const kNoLayer = {
  voxelLayer: null,
  lastVoxelLayer: null
};

function evaluate(
  conditions: Partial<PaintConditions>
): PaintAvailability {
  return PaintAvailability.evaluate({
    selection: {
      voxelLayer: "Ground",
      lastVoxelLayer: "Ground"
    },
    hasBlock: true,
    suspended: false,
    access: MAP_CAPABILITY_TABLE.full,
    ...conditions
  });
}

describe("PaintAvailability", () => {
  const cases: [string, Partial<PaintConditions>, string | null, string?, string?][] = [
    ["paints on a voxel layer", {}, null],
    [
      "offers to resume the last voxel layer from an object layer",
      { selection: kObjectLayer },
      BRUSH_NO_LAYER_REASON,
      "Object layer selected",
      "Roof"
    ],
    [
      "reports a map without any voxel layer",
      { selection: kNoLayer },
      BRUSH_NO_LAYER_REASON,
      "No voxel layer to paint on"
    ],
    [
      "reports a missing block before a missing voxel layer",
      { selection: kObjectLayer, hasBlock: false },
      BRUSH_NO_BLOCK_REASON,
      "No block to paint with"
    ],
    [
      "blocks silently while suspended, even without layer or block",
      { selection: kObjectLayer, hasBlock: false, suspended: true },
      BRUSH_SUSPENDED_REASON
    ],
    [
      "tells a role that cannot change voxels that the map is view only",
      { suspended: true, access: MAP_CAPABILITY_TABLE.none },
      BRUSH_VIEW_ONLY_REASON,
      "View only"
    ]
  ];

  for (const [title, conditions, reason, message, resumeLayer = null] of cases) {
    test(title, () => {
      const availability = evaluate(conditions);

      assert.equal(availability.blocked, reason !== null);
      assert.equal(availability.reason, reason);
      assert.deepEqual(
        availability.notice,
        message === undefined ? null : { message, resumeLayer }
      );
    });
  }

  test("equals compares the reason and the notice", () => {
    const resumable = evaluate({ selection: kObjectLayer });

    assert.ok(resumable.equals(evaluate({ selection: { ...kObjectLayer } })));
    assert.ok(!resumable.equals(evaluate({ selection: kNoLayer })));
    assert.ok(!resumable.equals(evaluate({ selection: kObjectLayer, suspended: true })));
  });

  test("watches everything it depends on, until every subscription is released", () => {
    const state = new EditorState({ preferences: new Preferences() });
    const access = Object.assign(new Emitter<{ change: () => void; }>(), mapAccess());
    const document = new VoxelDocument({ blocks: [createBlock({ id: 1 })] });
    const editorMap = Object.assign(createEditorMap(document.world), { blocks: document.blocks });
    const seen: (string | null)[] = [];
    const releases = PaintAvailability.watch(
      { state, access, editorMap } as unknown as VoxelMapEditing,
      ({ reason }) => seen.push(reason)
    );

    state.block.id = 1;
    state.selection.selectVoxelLayer("Ground");
    state.brush.suspended = true;
    document.world.addLayer("Roof");
    access.current = MAP_CAPABILITY_TABLE.none;
    access.emit("change");
    for (const release of releases) {
      release();
    }
    state.block.id = null;

    assert.deepEqual(seen, [
      BRUSH_NO_BLOCK_REASON,
      BRUSH_NO_LAYER_REASON,
      null,
      BRUSH_SUSPENDED_REASON,
      BRUSH_SUSPENDED_REASON,
      BRUSH_VIEW_ONLY_REASON
    ]);
  });
});
