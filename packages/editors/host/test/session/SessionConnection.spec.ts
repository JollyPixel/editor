// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";

// Import Third-party Dependencies
import { AssetId } from "@jolly-pixel/asset";
import {
  CATALOG_ROOM,
  CatalogClient,
  CatalogUnavailableError
} from "@jolly-pixel/asset-server/client";

// Import Internal Dependencies
import { EditorLaunch } from "#src/launch/EditorLaunch.ts";
import { CATALOG_TIMEOUT_MS } from "#src/connection/openCatalog.ts";
import type { StandaloneConnection } from "#src/connection/StandaloneConnection.ts";
import { SessionConnection } from "#src/session/SessionConnection.ts";
import {
  PEER_IDENTITY,
  fakeConnection
} from "../helpers/session/connection.ts";
import {
  FakeClient,
  fakeDocumentKind,
  snapshotMessage
} from "../helpers/rooms.ts";
import { silentLogger } from "../helpers/logs.ts";

// CONSTANTS
const kServerLink = {
  ready: true,
  on: () => undefined,
  off: () => undefined
};

function connect(
  client: FakeClient,
  options: Partial<StandaloneConnection> = {}
): Promise<SessionConnection> {
  return SessionConnection.connect({
    identity: PEER_IDENTITY,
    client,
    logger: silentLogger(),
    ...options
  });
}

describe("SessionConnection", () => {
  test("gives up on the catalog of a server link in time and closes its client", async(t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const client = new FakeClient();
    const connecting = connect(client, { server: kServerLink });
    await setImmediate();
    t.mock.timers.tick(CATALOG_TIMEOUT_MS);

    await assert.rejects(connecting, CatalogUnavailableError);
    assert.equal(client.destroyed, true);
  });

  test("shows the connection status of a server link only", async() => {
    for (const server of [kServerLink, undefined]) {
      const client = new FakeClient();
      const connecting = connect(client, { server });
      client.fakeRoom(CATALOG_ROOM).receive(snapshotMessage([]));
      const connection = await connecting;

      assert.equal(connection.connectionStatus !== null, server !== undefined);
      connection.dispose();
    }
  });

  test("uses the catalog its opener resolves, and closes the client when it rejects", async() => {
    const client = new FakeClient();
    const opening = CatalogClient.connect(client);
    client.fakeRoom(CATALOG_ROOM).receive(snapshotMessage([]));
    const catalog = await opening;

    const connection = await connect(client, {
      openCatalog: () => Promise.resolve(catalog)
    });
    assert.equal(connection.catalog, catalog);
    assert.equal(client.fakeRoom(CATALOG_ROOM).joins, 1);
    connection.dispose();

    const refused = new FakeClient();
    const failure = new Error("no catalog");
    await assert.rejects(connect(refused, {
      openCatalog: () => Promise.reject(failure)
    }), failure);
    assert.equal(refused.destroyed, true);
  });

  test("keeps what two sessions share joined until both leave, and closes the last on dispose", async() => {
    const kind = fakeDocumentKind("pixelart");
    const { client, connection } = await fakeConnection({ map: ["grass"] });
    const target = {
      accepts: "voxelmap",
      kinds: [kind]
    };
    const launch = new EditorLaunch(new AssetId("map"));
    const opening = connection.openSession({ ...target, launch });
    kind.resolveAll();
    const current = await opening;
    const tagged = await connection.openSession({ ...target, launch: launch.viewing("v1") });

    current.dispose();
    assert.equal(tagged.target.room, client.fakeRoom("voxelmap@v1:map"));
    assert.equal(client.fakeRoom("voxelmap:map").leaves, 1);
    assert.deepEqual(kind.documents.map(({ disposed }) => disposed), [false]);

    tagged.dispose();
    assert.equal(kind.documents[0].disposed, true);
    assert.equal(client.destroyed, false);

    await connection.openSession({ accepts: "voxelmap", kinds: [], launch });
    connection.dispose();
    assert.equal(client.fakeRoom("voxelmap:map").leaves, 2);
    assert.equal(client.destroyed, true);
  });
});
