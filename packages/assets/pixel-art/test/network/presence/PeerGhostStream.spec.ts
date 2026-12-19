// Import Node.js Dependencies
import {
  describe,
  mock,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { PeerGhostStream } from "#src/network/presence/PeerGhostStream.ts";
import type { PixelNetworkCommand } from "#src/network/protocol/types.ts";
import { command } from "../../fixtures/commands.ts";
import {
  readCalls,
  nextFrame
} from "../../helpers/mock.ts";
import { MockRoom } from "../../helpers/room.ts";

function createLayer() {
  return {
    set: mock.fn<(clientId: string, payload: string) => void>(),
    remove: mock.fn<(clientId: string) => void>(),
    clearAll: mock.fn<() => void>()
  };
}

function setup(
  room = new MockRoom(),
  merge?: (pending: string, next: string) => string
) {
  const layer = createLayer();
  const reconcile = mock.fn<(received: PixelNetworkCommand) => void>();
  const stream = new PeerGhostStream({
    room,
    key: "testGhost",
    decode: (value) => (typeof value === "string" ? value : undefined),
    layer,
    reconcile,
    merge
  });

  return {
    room,
    layer,
    reconcile,
    stream
  };
}

describe("PeerGhostStream — local reporting", () => {
  test("reports the latest payload once on the next frame", async() => {
    const { room, stream } = setup();

    stream.report("a");
    stream.report("b");
    assert.deepStrictEqual(room.presencePatches, []);

    await nextFrame();

    assert.deepStrictEqual(room.presencePatches, [{ testGhost: "b" }]);
    assert.strictEqual(stream.pending, "b");
  });

  test("merges reports queued for the same frame, never one already published", async() => {
    const { room, stream } = setup(
      new MockRoom(),
      (pending, next) => pending + next
    );

    stream.report("a");
    stream.report("b");
    await nextFrame();
    stream.report("c");
    await nextFrame();

    assert.deepStrictEqual(room.presencePatches, [
      { testGhost: "ab" },
      { testGhost: "c" }
    ]);
  });

  test("cancelPending drops the queued report", async() => {
    const { room, stream } = setup();

    stream.report("a");
    stream.cancelPending();
    await nextFrame();

    assert.deepStrictEqual(room.presencePatches, []);
    assert.strictEqual(stream.pending, undefined);
  });

  test("clearLocal cancels the queued report and publishes null", async() => {
    const { room, stream } = setup();

    stream.report("a");
    stream.clearLocal();
    await nextFrame();

    assert.deepStrictEqual(room.presencePatches, [{ testGhost: null }]);
  });
});

describe("PeerGhostStream — remote peers", () => {
  test("applies ghosts already stored in peer presence", () => {
    const room = new MockRoom();
    room.seedPeer("peer-B", { presence: { testGhost: "ghost" } });

    const { layer } = setup(room);

    assert.deepStrictEqual(readCalls(layer.set), [["peer-B", "ghost"]]);
  });

  test("keeps a still ghost until the peer clears it", (t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const { room, layer } = setup();

    room.emit("peer-presence", { clientId: "peer-B", patch: { testGhost: "ghost" } });
    t.mock.timers.tick(60_000);

    assert.strictEqual(layer.remove.mock.callCount(), 0);
  });

  test("null, an undecodable payload and peer-left remove the ghost", () => {
    const { room, layer } = setup();

    room.emit("peer-presence", { clientId: "peer-B", patch: { testGhost: "ghost" } });
    room.emit("peer-presence", { clientId: "peer-B", patch: { testGhost: null } });
    room.emit("peer-presence", { clientId: "peer-C", patch: { testGhost: "ghost" } });
    room.emit("peer-presence", { clientId: "peer-C", patch: { testGhost: 42 } });
    room.emit("peer-presence", { clientId: "peer-D", patch: { testGhost: "ghost" } });
    room.emit("peer-left", { clientId: "peer-D" });

    assert.deepStrictEqual(readCalls(layer.remove), [["peer-B"], ["peer-C"], ["peer-D"]]);
  });

  test("a snapshot clears every ghost", () => {
    const { room, layer } = setup();

    room.deliverSnapshot();

    assert.strictEqual(layer.clearAll.mock.callCount(), 1);
  });

  test("commands are handed to reconcile", () => {
    const { room, reconcile } = setup();
    const resized = command("resized", { size: { x: 1, y: 1 } });

    room.deliverCommand(resized);

    assert.deepStrictEqual(readCalls(reconcile), [[resized]]);
  });
});

describe("PeerGhostStream — destroy", () => {
  test("removes its room listeners, clears ghosts and cancels the pending report", async() => {
    const room = new MockRoom();
    const left = mock.fn();
    room.on("peer-left", left);
    const { layer, reconcile, stream } = setup(room);

    stream.report("a");
    stream.destroy();
    room.emit("peer-left", { clientId: "peer-B" });
    room.deliverCommand(command("resized", { size: { x: 1, y: 1 } }));
    await nextFrame();

    assert.strictEqual(left.mock.callCount(), 1);
    assert.strictEqual(reconcile.mock.callCount(), 0);
    assert.strictEqual(layer.clearAll.mock.callCount(), 1);
    assert.deepStrictEqual(room.presencePatches, []);
  });
});
