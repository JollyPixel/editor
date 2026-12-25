// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";

// Import Third-party Dependencies
import { CATALOG_ROOM } from "@jolly-pixel/asset-server/client";

// Import Internal Dependencies
import { ConnectionHandoff } from "#src/offline/ConnectionHandoff.ts";
import {
  FakeClient,
  snapshotMessage
} from "../helpers/rooms.ts";
import { PEER_IDENTITY } from "../helpers/session/connection.ts";

function guestHandoff() {
  const clients: FakeClient[] = [];
  const handoff = new ConnectionHandoff(() => {
    const client = new FakeClient();
    clients.push(client);

    return {
      identity: PEER_IDENTITY,
      client
    };
  });

  return {
    handoff,
    clients
  };
}

describe("ConnectionHandoff", () => {
  test("the launch read and the first connect share one client, later connects open their own", async() => {
    for (const first of ["launch", "connect"]) {
      const { handoff, clients } = guestHandoff();

      const reading = first === "launch" ? handoff.catalog() : null;
      const taken = handoff.take();
      const catalog = reading ?? handoff.catalog();
      clients[0].fakeRoom(CATALOG_ROOM).receive(snapshotMessage([]));

      assert.equal(clients.length, 1, first);
      assert.strictEqual(taken.client, clients[0]);
      assert.strictEqual(await taken.openCatalog?.(taken.client, {}), await catalog);

      const later = handoff.take();
      assert.strictEqual(later.client, clients[1]);
      assert.equal(later.openCatalog, undefined);

      handoff.release();
      assert.equal(clients[0].destroyed, false);
    }
  });

  test("releases the connection of a launch read that no connect took", async() => {
    const { handoff, clients } = guestHandoff();
    const catalog = handoff.catalog();
    clients[0].fakeRoom(CATALOG_ROOM).receive(snapshotMessage([]));
    await catalog;

    handoff.release();
    await setImmediate();

    assert.equal(clients[0].destroyed, true);
    assert.equal(clients[0].fakeRoom(CATALOG_ROOM).leaves, 1);
  });
});
