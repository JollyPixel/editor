// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  Client,
  LoopbackTransport,
  Server
} from "@jolly-pixel/network";

// Import Internal Dependencies
import { PeerInvites } from "#src/offline/peer/PeerInvites.ts";

test("PeerInvites admits same-browser tabs and live invites, and nobody else", async() => {
  const invites = new PeerInvites();
  const loopback = new LoopbackTransport({
    server: new Server({ auth: invites })
  });
  const cleared = invites.issue();
  invites.clear();

  for (const [credential, expected] of [
    [undefined, "ready"],
    [invites.issue(), "ready"],
    [cleared, "unauthorized"],
    ["forged", "unauthorized"],
    ["", "unauthorized"]
  ] as const) {
    const client = new Client({
      socket: () => loopback.connect({ credential })
    });
    const outcome = new Promise<string>((resolve) => {
      client.on("ready", () => resolve("ready"));
      client.on("unauthorized", () => resolve("unauthorized"));
    });
    client.room("probe").join();

    assert.equal(await outcome, expected, String(credential));
    client.destroy();
  }
});
