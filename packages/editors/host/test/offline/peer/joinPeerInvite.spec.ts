// Import Node.js Dependencies
import {
  describe,
  test,
  type TestContext
} from "node:test";
import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";

// Import Third-party Dependencies
import { BINARY_KIND } from "@jolly-pixel/asset-server";

// Import Internal Dependencies
import { PeerInvite } from "#src/connection/PeerInvite.ts";
import type { OfflineBackend } from "#src/offline/OfflineBackend.ts";
import { PeerConnectionError } from "#src/offline/peer/errors/PeerConnectionError.ts";
import { PeerHost } from "#src/offline/peer/PeerHost.ts";
import { PeerInvites } from "#src/offline/peer/PeerInvites.ts";
import { joinPeerInvite } from "#src/offline/peer/joinPeerInvite.ts";
import { BroadcastSignaling } from "#src/offline/peer/signaling/BroadcastSignaling.ts";
import { OfflineServer } from "#src/offline/server/OfflineServer.ts";
import { FakePeerConnection } from "../../helpers/offline/fakePeerConnection.ts";
import { stubProperty } from "../../helpers/stub.ts";
import { openDialog } from "../../helpers/ui/dialog.ts";

async function openHost(
  t: TestContext
): Promise<PeerHost> {
  t.after(stubProperty(globalThis, "RTCPeerConnection", FakePeerConnection));
  const invites = new PeerInvites();
  const server = await OfflineServer.openOwner({
    databaseName: `peer-host-${crypto.randomUUID()}`,
    release: () => undefined,
    project: () => {
      return {
        handlers: [],
        seed: {
          "readme.bin": {
            id: "readme",
            kind: BINARY_KIND,
            content: () => new Uint8Array([1])
          }
        }
      };
    }
  }, invites);
  const host = new PeerHost({
    signaling: new BroadcastSignaling(),
    invites,
    open: (credential) => server.bridgeSocket({ credential })
  });
  t.after(async() => {
    host.close();
    await server.close();
  });

  return host;
}

async function launchTarget(
  backend: OfflineBackend
): Promise<string | undefined> {
  const [source] = backend.launchSources(BINARY_KIND);

  return (await source.read())?.target.value;
}

describe("joinPeerInvite", () => {
  test("opens the host's assets, until the host stops sharing", async(t) => {
    const host = await openHost(t);
    const guest = await joinPeerInvite(host.invite());
    assert.equal(await launchTarget(guest), "readme");
    assert.equal(host.guests, 1);

    host.stop();

    const { dialog } = await openDialog(t);
    assert.equal(dialog.heading, "Session ended");
    assert.equal(host.guests, 0);
    assert.throws(() => guest.connect(), /host is unavailable/);
    assert.equal(FakePeerConnection.all.length, 0);
  });

  test("the host forgets a guest that leaves or loses its connection", async(t) => {
    const host = await openHost(t);
    for (const lost of [false, true]) {
      const guest = await joinPeerInvite(host.invite());
      assert.equal(host.guests, 1);

      if (lost) {
        FakePeerConnection.all[0].fail();
      }
      else {
        await guest.close();
        await setImmediate();
        assert.equal(document.querySelector("jolly-dialog"), null);
      }

      await t.waitFor(() => assert.equal(host.guests, 0));
      assert.equal(FakePeerConnection.all.length, 0);
    }
    document.body.replaceChildren();
  });

  test("tells a guest whose invite the host never issued, without serving it", async(t) => {
    const host = await openHost(t);
    const { host: id } = host.invite();
    const guest = await joinPeerInvite(new PeerInvite(id, "forged"));

    const { client } = guest.connect();
    client.room("probe").join();

    const { dialog } = await openDialog(t);
    assert.equal(dialog.heading, "Invite unavailable");
    client.destroy();
    await guest.close();
  });

  test("gives up on a host that is not sharing anymore", async(t) => {
    const host = await openHost(t);
    const invite = host.invite();
    host.stop();
    t.mock.timers.enable({ apis: ["setTimeout"] });

    const joining = joinPeerInvite(invite);
    await setImmediate();
    await setImmediate();
    t.mock.timers.tick(20_000);

    await assert.rejects(joining, PeerConnectionError);
    t.mock.timers.reset();
    const { dialog } = await openDialog(t);
    assert.equal(dialog.heading, "Host unreachable");
    assert.equal(FakePeerConnection.all.length, 0);

    host.close();
    assert.throws(() => host.invite(), /closed/);
  });
});
