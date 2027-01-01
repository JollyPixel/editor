// Import Node.js Dependencies
import { once } from "node:events";
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  ACCOUNTS_URL_PATH,
  GUEST_PARAM
} from "@jolly-pixel/accounts";
import type { Client } from "@jolly-pixel/network/client";

// Import Internal Dependencies
import { GOLEM_TOKENS_URL_PATH } from "#src/golem/api.ts";
import {
  PROJECT_URL_PATH,
  projectSettingsReplySchema
} from "#src/project/api.ts";
import { StudioClients } from "../../helpers/StudioClients.ts";
import {
  assertFailure,
  requestUpgrade,
  sendJson
} from "../../helpers/requests.ts";
import { serveBackend } from "../../helpers/serverBackend.ts";

// CONSTANTS
const kTimeoutMs = 20_000;

function answer(
  client: Client,
  name: string
): Promise<string> {
  const { promise, resolve } = Promise.withResolvers<string>();
  const room = client.room(name);
  room.on("sync", () => resolve("joined"));
  room.on("denied", () => resolve("denied"));
  room.join();

  return promise;
}

describe("project guests", { timeout: kTimeoutMs }, () => {
  test("open the catalog and the assets, and no other room", async() => {
    await using backend = await serveBackend({ guests: true });
    using clients = new StudioClients(backend);
    await backend.signedIn();
    const visitor = backend.browser();
    const guest = await visitor.client.enterAsGuest();

    const client = clients.guest(visitor);

    assert.match(guest.username, /^Guest\d{5}$/);
    for (const [room, expected] of [
      ["asset-catalog", "joined"],
      ["voxelmap:map-overworld", "joined"],
      ["accounts", "denied"],
      ["agent-chat", "denied"],
      ["studio-requests", "denied"]
    ]) {
      assert.equal(await answer(client, room), expected, room);
    }
  });

  test("read the project's rights and sections, and nothing an account owns", async() => {
    await using backend = await serveBackend({ guests: true });
    const alice = await backend.signedIn();
    const visitor = backend.browser();
    await visitor.client.enterAsGuest();
    const rights = await visitor.fetch(new URL(PROJECT_URL_PATH, backend.url));

    assert.deepEqual(new Set(Object.values(await rights.json())), new Set([false]));
    const sections = new URL(`${PROJECT_URL_PATH}sections`, backend.url);
    assert.equal((await visitor.fetch(sections)).status, 200);
    for (const path of [`${PROJECT_URL_PATH}settings`, GOLEM_TOKENS_URL_PATH]) {
      await assertFailure(
        await visitor.fetch(new URL(path, backend.url)),
        401,
        "unauthenticated"
      );
    }
    assert.equal(await visitor.client.me(), null);
    assert.notEqual(await alice.client.me(), null);
  });

  test("are refused by a project closed to them", async() => {
    await using backend = await serveBackend();
    await backend.signedIn();

    await assertFailure(
      await fetch(new URL(`.${ACCOUNTS_URL_PATH}guest`, backend.url), { method: "POST" }),
      403,
      "guests-refused"
    );
  });

  test("leave room for members once the project has all it takes", async() => {
    await using backend = await serveBackend({
      guests: true,
      maxGuestConnections: 1
    });
    using clients = new StudioClients(backend);
    const alice = await backend.signedIn();
    const visitor = backend.browser();
    await visitor.client.enterAsGuest();
    assert.equal(await answer(clients.guest(visitor), "asset-catalog"), "joined");

    const socketUrl = new URL(backend.socketUrl.replace("ws:", "http:"));
    socketUrl.search = GUEST_PARAM;
    const refused = await requestUpgrade(socketUrl);

    assert.equal(refused.statusCode, 503);
    await assert.rejects(backend.browser().client.enterAsGuest(), {
      code: "guests-full"
    });
    assert.equal(await answer(clients.person(alice), "asset-catalog"), "joined");
  });

  test("are disconnected when the project closes to them", async() => {
    await using backend = await serveBackend({ guests: true });
    using clients = new StudioClients(backend);
    const alice = await backend.signedIn();
    const visitor = backend.browser();
    await visitor.client.enterAsGuest();
    const client = clients.guest(visitor);
    const member = clients.person(alice);
    await Promise.all([
      answer(client, "asset-catalog"),
      answer(member, "asset-catalog")
    ]);
    const unauthorized = once(client, "unauthorized");
    const url = new URL(`${PROJECT_URL_PATH}settings`, backend.url);
    const { access, revision } = projectSettingsReplySchema.parse(
      await (await alice.fetch(url)).json()
    );

    const replaced = await sendJson(alice.confirmed, url, {
      revision,
      sections: {
        access: {
          access: {
            ...access,
            guests: false
          },
          renamedRoles: {}
        }
      }
    }, { method: "PUT" });

    assert.equal(replaced.status, 200);
    await unauthorized;
    assert.equal(member.ready, true);
  });
});
