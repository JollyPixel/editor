// Import Node.js Dependencies
import {
  describe,
  it,
  type TestContext
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import type { UvSyncMode } from "../../../../src/state/index.ts";
import { FakeFrames } from "../../../helpers/frames.ts";
import {
  atlasBlock,
  BridgeSession,
  rect,
  tile
} from "./BridgeSession.ts";

function setup(
  t: TestContext,
  mode: UvSyncMode
) {
  const frames = new FakeFrames(t);
  const session = new BridgeSession([
    atlasBlock(),
    atlasBlock({ id: 2, defaultTexture: tile(1, 0) })
  ], mode);

  return {
    frames,
    session,
    uv: session.uv
  };
}

describe("BlockUvBridge drag in live mode", () => {
  it("writes the latest rect of every dragged region once per frame", (t) => {
    const { frames, session, uv } = setup(t, "live");

    uv.previewMove("block-1", rect(16, 0));
    uv.previewMoveGroup([
      { id: "block-1", rect: rect(48, 16), slot: null },
      { id: "block-2", rect: rect(16, 16), slot: null }
    ]);
    assert.deepEqual(session.writes, []);

    frames.run();

    assert.deepEqual(session.writes, [1, 2]);
    assert.deepEqual(session.block.defaultTexture, tile(3, 1));
    assert.deepEqual(session.blocks.get(2)?.defaultTexture, tile(1, 1));
  });

  it("skips the frame when the drag is back on the block's rect", (t) => {
    const { frames, session, uv } = setup(t, "live");

    uv.previewMove("block-1", rect(16, 0));
    uv.previewMove("block-1", rect(0, 0));
    frames.run();

    assert.deepEqual(session.writes, []);
  });

  it("lets the drop win over a pending frame", (t) => {
    const { frames, session, uv } = setup(t, "live");

    uv.previewMove("block-1", rect(16, 0));
    uv.move("block-1", rect(32, 0));
    frames.run();

    assert.deepEqual(session.writes, [1]);
    assert.deepEqual(session.block.defaultTexture, tile(2, 0));
  });

  it("writes the pending rect as soon as the drag ends, and drops it on dispose", (t) => {
    const { frames, session, uv } = setup(t, "live");

    uv.previewMove("block-1", rect(16, 0));
    uv.emit("region-drag-ended", { id: "block-1", committed: false });
    assert.deepEqual(session.block.defaultTexture, tile(1, 0));
    assert.equal(frames.length, 0);

    uv.previewMove("block-1", rect(32, 0));
    session.bridge.dispose();
    frames.run();
    assert.deepEqual(session.writes, [1]);
  });
});

describe("BlockUvBridge drag in commit mode", () => {
  it("writes only the dropped rect, once", (t) => {
    const { frames, session, uv } = setup(t, "commit");

    uv.previewMove("block-1", rect(16, 0));
    assert.equal(frames.length, 0);
    assert.deepEqual(session.writes, []);

    uv.move("block-1", rect(32, 0));
    uv.endPreview("block-1", true);
    assert.deepEqual(session.writes, [1]);
    assert.deepEqual(session.block.defaultTexture, tile(2, 0));
  });

  it("writes nothing for a cancelled drag, then follows a switch to live mode", (t) => {
    const { frames, session, uv } = setup(t, "commit");

    uv.previewMove("block-1", rect(16, 0));
    uv.previewMove("block-1", rect(0, 0));
    uv.endPreview("block-1", false);
    assert.deepEqual(session.writes, []);

    session.uvSync.value = "live";
    uv.previewMove("block-1", rect(16, 0));
    frames.run();
    assert.deepEqual(session.writes, [1]);
  });
});
