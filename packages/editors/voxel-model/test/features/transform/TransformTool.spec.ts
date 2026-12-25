// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  restTarget,
  TransformTool
} from "#src/features/transform/TransformTool.ts";
import { createModelFixture } from "../../fixtures/model.ts";
import { modelAccess } from "../../fixtures/modelAccess.ts";
import {
  animateTarget,
  buildTarget
} from "../../fixtures/transformTargets.ts";

describe("TransformTool", () => {
  test("reads a mode the target does not edit as its first, and remembers it for later", () => {
    const build = buildTarget();
    const tool = new TransformTool(build);
    let changes = 0;
    tool.on("change", () => changes++);

    tool.mode = "size";
    tool.use(animateTarget());
    assert.equal(tool.mode, "pos");
    tool.mode = "size";
    assert.equal(tool.mode, "pos");
    tool.use(build);

    assert.deepEqual([tool.mode, changes], ["size", 3]);
  });
});

describe("restTarget", () => {
  test("locks a block during its drag and commits it, unless the model or the role forbids it", () => {
    const { addBlock } = createModelFixture();
    const block = addBlock();
    const locked = addBlock();
    const access = modelAccess();
    const calls: string[] = [];
    const rest = restTarget({
      hierarchy: {
        transform: (uuid) => calls.push(`commit ${uuid}`) > 0,
        isLocked: (uuid) => uuid === locked.uuid
      },
      lock: {
        claim: (uuid) => calls.push(`claim ${uuid}`),
        release: () => calls.push("release")
      },
      access
    });

    rest.begin?.(block);
    rest.end(block);
    rest.commit(block);
    assert.deepEqual(calls, [
      `claim ${block.uuid}`,
      `commit ${block.uuid}`,
      "release",
      `commit ${block.uuid}`
    ]);
    assert.deepEqual([rest.locks(locked), rest.locks(block)], [true, false]);

    access.grant("hierarchy");
    rest.end(block);
    assert.deepEqual([rest.writable, calls.at(-1)], [false, "release"]);
  });
});
