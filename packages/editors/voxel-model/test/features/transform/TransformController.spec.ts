// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { Emitter } from "@openally/emitt";

// Import Internal Dependencies
import {
  TransformController,
  type TransformEditing
} from "#src/features/transform/TransformController.ts";
import { TransformTool } from "#src/features/transform/TransformTool.ts";
import { at } from "../../fixtures/blocks.ts";
import { createHost } from "../../fixtures/host.ts";
import { createModelFixture } from "../../fixtures/model.ts";
import { BOB } from "../../fixtures/peers.ts";
import { modelShortcutLabels } from "../../fixtures/shortcuts.ts";
import { buildTarget } from "../../fixtures/transformTargets.ts";

// CONSTANTS
const kTyped = { x: 4, y: 5, z: 6 };

describe("TransformController", () => {
  test("reads and writes the selected block in the tool's mode and space, unless it is locked", () => {
    const { addBlock, blocks, selection } = createModelFixture();
    const parent = addBlock({ transform: at(1, 0, 0) });
    const block = addBlock({ parentId: parent.uuid, transform: at(1.23456, 2, 3) });
    const committed: string[] = [];
    let holder: typeof BOB | null = null;
    const tool = new TransformTool({
      ...buildTarget(),
      locks: ({ uuid }) => uuid === parent.uuid,
      commit: ({ uuid }) => void committed.push(uuid)
    });
    const controller = new TransformController(createHost());
    assert.deepEqual([controller.disabled, controller.modes, controller.mode], [true, [], "pos"]);
    controller.attach({
      blocks,
      selection,
      tool,
      gizmo: new Emitter(),
      lock: Object.assign(new Emitter(), { lockedBy: () => holder }),
      shortcuts: modelShortcutLabels()
    } as unknown as TransformEditing);

    selection.select(block.uuid);
    assert.deepEqual([controller.selected, controller.disabled], [true, false]);
    assert.deepEqual(controller.axisValues, { x: 1.235, y: 2, z: 3 });
    controller.space = "world";
    assert.equal(controller.axisValues.x, 2.235);
    controller.axisValues = kTyped;
    assert.deepEqual([block.position.toArray(), committed], [[3, 5, 6], [block.uuid]]);

    controller.mode = "size";
    controller.axisValues = kTyped;
    assert.deepEqual(block.size.toArray(), [4, 5, 6]);
    blocks.applyTransform(block.uuid, at(0, 0, 0));
    assert.deepEqual(controller.axisValues, { x: 1, y: 1, z: 1 });

    holder = BOB;
    controller.axisValues = kTyped;
    holder = null;
    selection.select(parent.uuid);
    assert.equal(controller.disabled, true);
    controller.axisValues = kTyped;
    assert.deepEqual([block.size.x, parent.size.x, committed.length], [1, 1, 2]);
  });
});
