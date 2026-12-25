// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { CATALOG_VIEW_ROOM } from "@jolly-pixel/asset-server/client";

// Import Internal Dependencies
import { shareLinkConnection } from "#src/connection/shareLink.ts";
import {
  FakeClient,
  record,
  snapshotMessage
} from "../helpers/rooms.ts";
import { openDialog } from "../helpers/ui/dialog.ts";
import { recordWebSockets } from "../helpers/webSocket.ts";

// CONSTANTS
const kUnauthorized = 4401;

describe("shareLinkConnection", () => {
  test("offers the token of the link to the page's server, or to the socket it names", (t) => {
    const sockets = recordWebSockets(t);
    for (const [socket, url] of [
      [null, "ws://localhost/ws-sync"],
      ["/p/map/ws-sync", "ws://localhost/p/map/ws-sync"],
      ["https://play.test/ws", "wss://play.test/ws"]
    ] as const) {
      const { client } = shareLinkConnection({ token: "token1", socket });
      client.room("probe").join();
      client.destroy();

      const [opened] = sockets.splice(0);
      assert.equal(opened.url, url);
      assert.ok(opened.protocols.some((protocol) => protocol.endsWith(btoa("token1"))));
    }
  });

  test("reads the view-only catalog, which lists what the link shares", async() => {
    const { client, openCatalog } = shareLinkConnection({ token: "token1", socket: null });
    const guest = new FakeClient();

    const opening = openCatalog?.(guest, {});
    guest.fakeRoom(CATALOG_VIEW_ROOM).receive(snapshotMessage([record("map", "voxelmap")]));

    assert.equal((await opening)?.record("map")?.kind, "voxelmap");
    client.destroy();
  });

  test("says the link ended once the server refuses it, and offers to reload", async(t) => {
    const reload = t.mock.method(location, "reload", () => undefined);
    const sockets = recordWebSockets(t);
    for (const [label, reloads] of [["Close", 0], ["Reload", 1]] as const) {
      const { client } = shareLinkConnection({ token: "token1", socket: null });
      client.room("probe").join();
      sockets.at(-1)?.close(kUnauthorized);

      const { dialog, buttons } = await openDialog(t);
      assert.equal(dialog.heading, "Link unavailable");
      buttons.get(label)?.click();

      await t.waitFor(() => assert.equal(dialog.open, false));
      assert.equal(reload.mock.callCount(), reloads);
      dialog.remove();
      client.destroy();
    }
  });
});
