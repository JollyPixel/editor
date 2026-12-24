// Import Node.js Dependencies
import {
  describe,
  mock,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  UVMap,
  UVRegion,
  type PeerUVPreviewState
} from "@jolly-pixel/pixel-draw.renderer";

// Import Internal Dependencies
import { UVGhostSync } from "#src/network/presence/UVGhostSync.ts";
import {
  command,
  freeRegion,
  stackedRegion
} from "../../fixtures/commands.ts";
import { asCanvas } from "../../helpers/canvas.ts";
import {
  mockGhostLayer,
  nextFrame,
  readCalls
} from "../../helpers/mock.ts";
import { MockRoom } from "../../helpers/room.ts";

// CONSTANTS
const kSize = { x: 8, y: 8 };
const kStacked = new UVRegion(stackedRegion("region-A"));
const kFree = kStacked.free().resized({ x: 0, y: 0, width: 5, height: 4 }, "front");
const kPayload = {
  id: "region-A",
  face: null,
  layout: kStacked.toLayout()
};

function setup() {
  const overlay = {
    ...mockGhostLayer<PeerUVPreviewState>(),
    removeByRegion: mock.fn<(id: string) => void>()
  };
  const uv = new UVMap({ getCanvasSize: () => kSize });
  uv.restore(kStacked.toJSON());
  uv.restore(stackedRegion("region-B"));
  uv.select("region-A");
  const onRemoteRegionDragging = mock.fn<(region: UVRegion) => void>();
  const room = new MockRoom();
  const sync = new UVGhostSync({
    room,
    canvas: asCanvas({
      uv,
      peerPresence: { uv: overlay }
    }),
    color: (clientId, profile) => `${clientId}:${String(profile.tint)}`,
    onRemoteRegionDragging
  });

  return {
    room,
    uv,
    overlay,
    onRemoteRegionDragging,
    sync
  };
}

describe("UVGhostSync — local drag", () => {
  test("publishes the layout and slot of the selected region only, once per frame", async() => {
    const { room, uv } = setup();
    uv.emit("region-dragging", { region: kStacked, face: null });
    uv.emit("region-dragging", { region: new UVRegion(stackedRegion("region-B")), face: null });
    await nextFrame();
    uv.emit("region-dragging", { region: kStacked, face: null });
    uv.emit("region-dragging", { region: kFree, face: "front" });
    await nextFrame();

    assert.deepEqual(room.presencePatches, [
      { uvGhost: kPayload },
      { uvGhost: { id: "region-A", face: "front", layout: kFree.toLayout() } }
    ]);
  });

  test("a commit of the dragged region drops the queued ghost, one of another keeps it", async() => {
    const rect = { x: 4, y: 4, width: 2, height: 2 };
    const commits: [name: string, commit: (uv: UVMap) => unknown, patches: object[]][] = [
      ["move", (uv) => uv.move("region-A", rect), []],
      ["state", (uv) => uv.applyState("region-A", "free"), []],
      ["other move", (uv) => uv.move("region-B", rect), [{ uvGhost: kPayload }]]
    ];
    for (const [name, commit, patches] of commits) {
      const { room, uv } = setup();
      uv.emit("region-dragging", { region: kStacked, face: null });
      commit(uv);
      await nextFrame();
      assert.deepEqual(room.presencePatches, patches, name);
    }
  });

  test("the end of a drag clears the ghost at once, committed or not", async() => {
    for (const committed of [true, false]) {
      const { room, uv } = setup();
      uv.emit("region-dragging", { region: kStacked, face: null });
      uv.emit("region-drag-ended", { id: "region-A", committed });
      assert.deepEqual(room.presencePatches, [{ uvGhost: null }]);
      await nextFrame();
      assert.equal(room.presencePatches.length, 1);
    }
  });

  test("destroy stops publishing", async() => {
    const { room, uv, overlay, sync } = setup();
    sync.destroy();
    uv.emit("region-dragging", { region: kStacked, face: null });
    uv.emit("region-drag-ended", { id: "region-A", committed: false });
    await nextFrame();

    assert.deepEqual(room.presencePatches, []);
    assert.equal(overlay.clearAll.mock.callCount(), 1);
  });
});

describe("UVGhostSync — peers", () => {
  test("draws and reports a peer's drag in the peer's color, until it leaves", () => {
    const { room, overlay, onRemoteRegionDragging } = setup();
    room.seedPeer("peer-B", { profile: { tint: "red" } });
    room.presents("peer-B", {
      uvGhost: { id: "region-A", face: "front", layout: kFree.toLayout() }
    });

    const [[clientId, state]] = readCalls(overlay.set);
    assert.equal(clientId, "peer-B");
    assert.deepEqual([state.region.id, state.face], ["region-A", "front"]);
    assert.deepEqual([state.color, state.region.color], ["peer-B:red", "peer-B:red"]);
    assert.deepEqual(state.region.toLayout(), kFree.toLayout());
    assert.deepEqual(readCalls(onRemoteRegionDragging), [[state.region]]);

    room.removePeer("peer-B");
    room.deliverSnapshot();
    assert.deepEqual(readCalls(overlay.remove), [["peer-B"]]);
    assert.equal(overlay.clearAll.mock.callCount(), 1);
  });

  test("ignores a malformed payload", () => {
    const { room, overlay, onRemoteRegionDragging } = setup();
    for (const uvGhost of [
      "not-an-object",
      { ...kPayload, id: 1 },
      { id: "region-A", face: null },
      { id: "region-A", layout: kPayload.layout },
      { ...kPayload, layout: { state: "unfolded" } },
      { ...kPayload, face: 3 }
    ]) {
      room.presents("peer-B", { uvGhost });
      assert.equal(overlay.set.mock.callCount(), 0, JSON.stringify(uvGhost));
    }
    assert.equal(onRemoteRegionDragging.mock.callCount(), 0);
  });

  test("a region command removes the ghosts of that region", () => {
    const { room, overlay } = setup();
    const rect = { x: 0, y: 0, width: 1, height: 1 };
    room.deliverCommand(command("uv-region-moved", { id: "r1", face: null, rect }));
    room.deliverCommand(command("uv-region-deleted", { id: "r2" }));
    room.deliverCommand(command("uv-region-state-changed", { region: freeRegion("r3") }));
    room.deliverCommand(command("resized", { size: { x: 1, y: 1 } }));

    assert.deepEqual(readCalls(overlay.removeByRegion), [["r1"], ["r2"], ["r3"]]);
  });
});
