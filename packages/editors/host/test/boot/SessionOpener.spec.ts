// Import Node.js Dependencies
import {
  afterEach,
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";

// Import Third-party Dependencies
import { AssetId } from "@jolly-pixel/asset";
import { CATALOG_ROOM } from "@jolly-pixel/asset-server/client";

// Import Internal Dependencies
import {
  SessionOpener,
  type SessionOpenerOptions
} from "#src/boot/SessionOpener.ts";
import { IDENTITY_STORAGE_KEY } from "#src/connection/server.ts";
import { EditorLaunch } from "#src/launch/EditorLaunch.ts";
import { CatalogShare } from "#src/shell/catalog/CatalogShare.ts";
import type { LaunchIdentity } from "#src/shell/protocol.ts";
import { silentLogger } from "../helpers/logs.ts";
import {
  FakeClient,
  record,
  snapshotMessage
} from "../helpers/rooms.ts";
import { PEER_IDENTITY } from "../helpers/session/connection.ts";
import { fakeShell } from "../helpers/shell.ts";

// CONSTANTS
const kSnapshot = snapshotMessage([record("map", "voxelmap")]);
const kQueried = new EditorLaunch(new AssetId("map"));

async function shellLaunch(
  identity: LaunchIdentity | null = null
) {
  const shellClient = new FakeClient();
  const opening = CatalogShare.open(shellClient);
  shellClient.fakeRoom(CATALOG_ROOM).receive(kSnapshot);
  const share = await opening;
  const connector = new MessageChannel();
  const stop = share.serve(connector.port1);
  const { shell } = fakeShell({
    origin: location.origin,
    ports: { catalog: connector.port2 },
    identity
  });

  return {
    launch: new EditorLaunch(new AssetId("map"), shell),
    [Symbol.dispose]: () => {
      stop();
      share.dispose();
    }
  };
}

function opener(
  options: Pick<SessionOpenerOptions, "connect" | "queried"> = {}
): SessionOpener {
  return new SessionOpener({
    definition: {
      accepts: "voxelmap",
      identity: { title: "Join" },
      kinds: [],
      mount: () => Promise.reject(new Error("not mounted"))
    },
    logger: silentLogger(),
    ...options
  });
}

function connecting(
  client: FakeClient
): Pick<SessionOpenerOptions, "connect"> {
  return {
    connect: () => {
      return {
        identity: PEER_IDENTITY,
        client
      };
    }
  };
}

describe("SessionOpener", () => {
  afterEach(() => sessionStorage.clear());

  test("an early session takes its catalog from the shell launch", async() => {
    using shell = await shellLaunch();
    const client = new FakeClient();

    const sessions = opener({ ...connecting(client), queried: kQueried });
    const session = await sessions.open(shell.launch);

    assert.equal(session.target.record.id, "map");
    assert.equal(client.rooms.has(CATALOG_ROOM), false);
    sessions.dispose();
    await assert.rejects(sessions.open(shell.launch), /disposed/);
  });

  test("an online session joins as the launch identity, not the stored name", async() => {
    sessionStorage.setItem(IDENTITY_STORAGE_KEY, "bob");
    using shell = await shellLaunch({
      username: "alice",
      peerId: "peer-alice"
    });

    const sessions = opener({ queried: kQueried });
    const { identity } = await sessions.open(shell.launch);
    sessions.dispose();

    assert.deepEqual([identity.username, identity.peerId], ["alice", "peer-alice"]);
  });

  test("a launch without a shell catalog opens one on the client", async() => {
    const client = new FakeClient();

    const sessions = opener(connecting(client));
    const opening = sessions.open(kQueried);
    await setImmediate();
    client.fakeRoom(CATALOG_ROOM).receive(kSnapshot);

    assert.equal((await opening).target.record.id, "map");
    sessions.dispose();
  });

  test("disposing before the launch releases the early session client", async() => {
    const client = new FakeClient();

    opener({ ...connecting(client), queried: kQueried }).dispose();
    await setImmediate();

    assert.equal(client.destroyed, true);
  });
});
