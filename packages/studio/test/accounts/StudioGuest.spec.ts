// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { UNAUTHORIZED_CLOSE_CODE } from "@jolly-pixel/network";
import { Client } from "@jolly-pixel/network/client";
import { Preferences } from "@jolly-pixel/preferences";

// Import Internal Dependencies
import { StudioGuest } from "../../src/accounts/StudioGuest.ts";
import { StudioClients } from "../../src/api/StudioClients.ts";
import { StudioProjectSettings } from "../../src/project/StudioProjectSettings.ts";
import { IdleSocket } from "../helpers/idleSocket.ts";
import {
  serveBackend,
  signIn
} from "../helpers/studioBackend.ts";

async function guestHarness(
  guests: boolean
) {
  const backend = await serveBackend({ guests });
  await signIn(backend, "Olga");
  const page = backend.browser();
  const sockets: IdleSocket[] = [];
  const state = {
    reloads: 0,
    hasAccount: false
  };

  const { project: client } = StudioClients.at(backend.url, {
    fetch: page.fetch,
    confirm: async() => null
  });
  function enter() {
    const project = StudioProjectSettings.open(client);
    project.catch(() => undefined);

    return StudioGuest.enter({
      accounts: page.client,
      connect: (profile) => new Client({
        profile,
        socket: () => {
          const socket = new IdleSocket();
          sockets.push(socket);

          return socket;
        }
      }),
      preferences: new Preferences(),
      signIn: async() => state.hasAccount,
      reload: () => state.reloads++
    }, project);
  }

  return {
    backend,
    sockets,
    state,
    enter,
    admitted: async() => {
      const admission = await enter();
      assert.ok(admission.status === "entered");

      return admission.user;
    }
  };
}

describe("StudioGuest", () => {
  test("enters under a random name that a reload keeps, with no project right", async() => {
    const { backend, admitted } = await guestHarness(true);
    await using _ = backend;

    const guest = await admitted();
    const again = await admitted();

    assert.match(guest.identity.username, /^Guest\d+$/);
    assert.deepEqual(again.identity, guest.identity);
    assert.ok(Object.values(guest.rights.toJSON()).every((right) => !right));
    assert.equal(guest.socket.searchParams.has("guest"), true);
  });

  test("is refused by a project that takes no guest", async() => {
    const { backend, enter } = await guestHarness(false);
    await using _ = backend;

    assert.deepEqual(await enter(), { status: "refused" });
  });

  test("reloads once refused, or once signed in", async() => {
    const { backend, admitted, sockets, state } = await guestHarness(true);
    await using _ = backend;
    const guest = await admitted();

    await guest.signIn();
    assert.equal(state.reloads, 0);

    state.hasAccount = true;
    await guest.signIn();
    sockets[0].emit("close", { code: UNAUTHORIZED_CLOSE_CODE });
    assert.equal(state.reloads, 2);
  });
});
