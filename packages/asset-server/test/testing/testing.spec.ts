// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { UnknownAssetError } from "#src/index.ts";
import {
  FoldedAsset,
  LiveAssetSession,
  openAssetProject,
  type MockAssetRoom
} from "#src/testing/index.ts";
import { bytes } from "../helpers/bytes.ts";
import {
  COUNTER_INCREMENTED,
  counterHandler,
  liveCounterHandler,
  type CounterCommand,
  type CounterState
} from "../helpers/kinds.ts";

// CONSTANTS
const kIncrement = { action: "increment" } as const;

class CounterDocument {
  value = 0;
  disposed = false;
}

function counterDocumentKind() {
  return {
    syncDocument(
      room: MockAssetRoom<CounterCommand, unknown>
    ) {
      const document = new CounterDocument();
      const { promise, resolve } = Promise.withResolvers<void>();
      room.on("message", (message) => {
        if (message.type === "snapshot") {
          document.value = (message.data as CounterState).value;
          resolve();
        }
        else if (message.type === "command") {
          document.value++;
        }
      });

      return {
        document,
        ready: promise,
        dispose: () => {
          document.disposed = true;
        }
      };
    }
  };
}

function counterSession() {
  return new LiveAssetSession(liveCounterHandler(), counterDocumentKind(), {
    converged: ({ value }, state, clientId) => assert.equal(value, state.value, clientId)
  });
}

describe("LiveAssetSession", () => {
  test("joins peers on the room's state, and settles every message between them", async() => {
    const session = counterSession();
    await session.send("X", kIncrement);
    const alice = await session.join("A");
    const bob = await session.join("B");
    assert.equal(alice.document.value, 1);

    alice.room.send({ ...kIncrement, clientId: "A", seq: 1, timestamp: 1 });
    await session.send("X", kIncrement);
    assert.equal(bob.document.value, 1);
    await session.settle();

    assert.deepEqual([session.state.value, bob.document.value], [3, 3]);
    assert.deepEqual(alice.room.sent, []);
  });

  test("answers a resync request, and fails to settle a peer that differs from the room", async() => {
    const session = counterSession();
    const { document, room } = await session.join("A");

    document.value = 9;
    await assert.rejects(session.settle(), assert.AssertionError);
    room.resync();
    await session.settle();
    assert.equal(document.value, 0);
    assert.equal(room.resyncs, 0);

    session.dispose();
    assert.equal(document.disposed, true);
    assert.deepEqual(session.peers, []);
  });
});

test("FoldedAsset replays a load and stored commands, and reloads what it serializes", async() => {
  const asset = new FoldedAsset(liveCounterHandler()).load(bytes("4")).command(kIncrement);

  assert.equal(asset.state.value, 5);
  assert.equal((await asset.reloaded()).state.value, 5);
  assert.deepEqual(asset.live().snapshot(), { value: 5 });
  assert.throws(() => new FoldedAsset(counterHandler()).live(), /"counter" has no live commands/);
});

test("openAssetProject stores what a joined client sends, and writes it to the source", async() => {
  await using project = await openAssetProject({
    handlers: [liveCounterHandler()],
    files: { "a.counter": bytes("1") }
  });
  const { backend, source } = project;
  const [{ id }] = backend.catalog.snapshot().assets;

  const client = await project.join("A", id);
  await client.send(kIncrement);
  await backend.flush(id);

  assert.ok(client.received.length > 0);
  assert.equal((await project.events(id, COUNTER_INCREMENTED)).length, 1);
  assert.ok((await project.events(id)).length > 1);
  assert.deepEqual(await source.read("a.counter"), bytes("2"));
  await assert.rejects(project.join("A", "missing"), UnknownAssetError);
});
