// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { CHANNEL_TRANSPORT_TAG } from "@jolly-pixel/network";

// Import Internal Dependencies
import { OwnerMonitor } from "#src/offline/shared-tab/OwnerMonitor.ts";
import {
  DISCOVERY_INTERVAL_MS,
  DISCOVERY_TIMEOUT_MS,
  parseOwnerMessage,
  type OwnerMessage
} from "#src/offline/shared-tab/protocol.ts";

// CONSTANTS
const kOwnerReply = {
  type: "owner",
  tab: "tab-a",
  owner: "owner-1"
} as const;

function createMonitor(
  lock: string = crypto.randomUUID()
) {
  const posted: OwnerMessage[] = [];
  const lost: string[] = [];
  const monitor = new OwnerMonitor({
    channel: {
      postMessage: (message: OwnerMessage) => posted.push(message)
    },
    tab: "tab-a",
    lock,
    onLost: () => lost.push(lock)
  });

  return {
    monitor,
    posted,
    lost
  };
}

describe("OwnerMonitor", () => {
  test("says hello at each interval, and resolves as soon as an owner replies", async(t) => {
    t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
    const { monitor, posted } = createMonitor();

    const discovered = monitor.discover();
    t.mock.timers.tick(DISCOVERY_INTERVAL_MS);
    await Promise.resolve();
    monitor.handle(kOwnerReply);

    assert.equal(await discovered, "owner-1");
    assert.equal(monitor.owner, "owner-1");
    assert.deepEqual(posted, [
      { type: "hello", tab: "tab-a" },
      { type: "hello", tab: "tab-a" }
    ]);
    monitor.stop();
  });

  test("rejects when no owner replies in time", async(t) => {
    t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
    const { monitor } = createMonitor();

    const discovered = monitor.discover();
    for (let elapsed = 0; elapsed <= DISCOVERY_TIMEOUT_MS; elapsed += DISCOVERY_INTERVAL_MS) {
      t.mock.timers.tick(DISCOVERY_INTERVAL_MS);
      await Promise.resolve();
    }

    await assert.rejects(discovered, /did not respond/);
  });

  test("reports the owner lost once it releases the database lock, unless stopped", async() => {
    for (const stopped of [false, true]) {
      const lock = crypto.randomUUID();
      const held = Promise.withResolvers<void>();
      const released = Promise.withResolvers<void>();
      void navigator.locks.request(lock, () => {
        held.resolve();

        return released.promise;
      });
      await held.promise;
      const { monitor, lost } = createMonitor(lock);
      monitor.handle(kOwnerReply);
      await monitor.discover();
      assert.deepEqual(lost, []);

      if (stopped) {
        monitor.stop();
      }
      released.resolve();
      await navigator.locks.request(lock, () => undefined);

      assert.deepEqual(lost, stopped ? [] : [lock]);
    }
  });
});

test("parseOwnerMessage reads owner messages only, not the transport's on the same port", () => {
  assert.deepEqual(parseOwnerMessage(kOwnerReply), kOwnerReply);
  for (const message of [
    { type: "owner", tab: "tab-a" },
    { type: "stopping", tab: "*", owner: "owner-1" },
    { tag: CHANNEL_TRANSPORT_TAG, type: "close", host: "owner-1", socket: "socket-1" },
    null
  ]) {
    assert.equal(parseOwnerMessage(message), undefined, JSON.stringify(message));
  }
});
