// Import Node.js Dependencies
import {
  afterEach,
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";

// Import Third-party Dependencies
import {
  AccountsRequestError,
  type Member
} from "@jolly-pixel/accounts";
import { UNAUTHORIZED_CLOSE_CODE } from "@jolly-pixel/network";
import {
  Client,
  type ClientSocket,
  type ClientSocketEvent,
  type ClientSocketEventType
} from "@jolly-pixel/network/client";
import { ProjectRights } from "@jolly-pixel/server";

// Import Internal Dependencies
import {
  StudioSignedIn,
  type StudioAccountsClient,
  type StudioSignInOptions
} from "../../src/accounts/StudioSignedIn.ts";
import { STUDIO_USER_CHANGE } from "../../src/accounts/StudioUser.ts";
import { StudioClients } from "../../src/api/StudioClients.ts";
import { ALICE } from "../helpers/account.ts";
import { DEFAULT_SECTIONS } from "../helpers/gameSettings.ts";

// CONSTANTS
const kAccountState: Record<string, unknown> = {
  "/api/preferences/": { scopes: {} },
  "/api/project/": {
    ...ProjectRights.NONE.toJSON(),
    share: true
  },
  "/api/project/sections": DEFAULT_SECTIONS
};
const kNativeChannel = globalThis.BroadcastChannel;

class IdleSocket implements ClientSocket {
  #listeners: Array<[ClientSocketEventType, (event: ClientSocketEvent) => void]> = [];

  send(): void {
    return undefined;
  }

  close(): void {
    this.emit("close", { code: 1000 });
  }

  addEventListener(
    type: ClientSocketEventType,
    listener: (event: ClientSocketEvent) => void
  ): void {
    this.#listeners.push([type, listener]);
  }

  emit(
    type: ClientSocketEventType,
    event: ClientSocketEvent
  ): void {
    for (const [listened, listener] of this.#listeners) {
      if (listened === type) {
        listener(event);
      }
    }
  }
}

function signInHarness(
  accounts: Partial<StudioAccountsClient> = {}
) {
  const channels: BroadcastChannel[] = [];
  globalThis.BroadcastChannel = class extends kNativeChannel {
    constructor(name: string) {
      super(name);
      channels.push(this);
    }
  };
  const requests: string[] = [];
  const sockets: IdleSocket[] = [];
  const replies: Response[] = [];
  const state = {
    reloads: 0,
    signIns: 0,
    signedIn: true
  };
  const options: StudioSignInOptions = {
    accounts: {
      me: async() => ALICE,
      replaceAvatar: async() => ALICE,
      logout: async() => undefined,
      ...accounts
    },
    signIn: async() => {
      state.signIns++;
      state.signedIn = true;

      return ALICE;
    },
    api: StudioClients.at("http://localhost/", {
      confirm: async() => null,
      fetch: async(input, init) => {
        const { pathname, search } = new URL(String(input));
        requests.push(`${init?.method} ${pathname}${search}`);

        return replies.shift() ?? (state.signedIn ?
          Response.json(kAccountState[pathname]) :
          new Response(null, { status: 401 }));
      }
    }),
    connect: (profile) => new Client({
      profile,
      socket: () => {
        const socket = new IdleSocket();
        sockets.push(socket);

        return socket;
      }
    }),
    reload: () => state.reloads++
  };

  return {
    options,
    requests,
    sockets,
    replies,
    state,
    open: () => StudioSignedIn.open(options),
    [Symbol.dispose]: () => {
      for (const channel of channels) {
        channel.close();
      }
    }
  };
}

afterEach(() => {
  globalThis.BroadcastChannel = kNativeChannel;
});

describe("StudioSignedIn.open", () => {
  test("reads the account state once, while it checks the session", async() => {
    const session = Promise.withResolvers<Member>();
    using harness = signInHarness({
      me: () => session.promise
    });

    const opening = harness.open();
    await setImmediate();
    assert.equal(harness.requests.length, 3);
    session.resolve(ALICE);
    const signedIn = await opening;

    assert.equal(harness.requests.length, 3);
    assert.equal(harness.state.signIns, 0);
    assert.equal(signedIn.rights.allows("share"), true);
  });

  test("asks an outsider to sign in, then reads the account state again", async() => {
    for (const me of [
      async() => null,
      () => Promise.reject(new AccountsRequestError(403, "membership-required", "no")),
      () => Promise.reject(new AccountsRequestError(403, "account-pending", "no"))
    ]) {
      using harness = signInHarness({ me });
      harness.state.signedIn = false;

      const signedIn = await harness.open();

      assert.equal(harness.state.signIns, 1);
      assert.equal(signedIn.rights.allows("share"), true);
    }

    using offline = signInHarness({
      me: () => Promise.reject(new Error("offline"))
    });
    await assert.rejects(offline.open(), /offline/);
    assert.equal(offline.state.signIns, 0);
  });
});

describe("StudioSignedIn", () => {
  test("renews a refused shell connection and reconnects it", async() => {
    using harness = signInHarness();
    await harness.open();

    harness.sockets[0].emit("close", { code: UNAUTHORIZED_CLOSE_CODE });
    await setImmediate();

    assert.equal(harness.sockets.length, 2);
  });

  test("reloads the page after adding a package, the settings after a refusal", async() => {
    using harness = signInHarness();
    const { replies, requests, state } = harness;
    const signedIn = await harness.open();
    const addition = {
      revision: "1",
      name: "editor.terrain"
    };

    requests.length = 0;
    replies.push(
      Response.json({ code: "stale-settings", message: "no" }, { status: 409 }),
      Response.error()
    );
    await assert.rejects(signedIn.addPackage(addition), { status: 409 });
    assert.equal(state.reloads, 0);
    assert.deepEqual(requests.map((request) => request.split(" ")[0]), ["POST", "GET"]);

    replies.push(new Response(null, { status: 204 }));
    await signedIn.addPackage(addition);
    assert.equal(state.reloads, 1);
  });

  test("launches editors with the avatar it was given last", async() => {
    const avatar = "/api/accounts/avatars/alice-id?v=2";
    using harness = signInHarness({
      replaceAvatar: async() => {
        return { ...ALICE, avatar };
      }
    });
    const signedIn = await harness.open();
    let changes = 0;
    signedIn.addEventListener(STUDIO_USER_CHANGE, () => changes++);

    await signedIn.replaceAvatar(new Blob());

    assert.partialDeepStrictEqual(signedIn.identity, { avatar, peerId: ALICE.id });
    assert.equal(changes, 1);
  });

  test("reloads the page on sign-out, even when the server refuses it", async() => {
    using harness = signInHarness({
      logout: () => Promise.reject(new Error("offline"))
    });
    const signedIn = await harness.open();

    await assert.rejects(signedIn.signOut(), /offline/);

    assert.equal(harness.state.reloads, 1);
  });

  test("downloads the project and the game", async() => {
    using harness = signInHarness();
    const signedIn = await harness.open();

    for (const [download, fileName] of [
      [() => signedIn.exportProject(), "project.zip"],
      [() => signedIn.exportGame("all"), "game.zip"]
    ] as const) {
      harness.replies.push(new Response("zip", {
        headers: {
          "content-disposition": `attachment; filename="${fileName}"`
        }
      }));

      assert.equal((await download()).fileName, fileName);
    }
    assert.match(harness.requests.at(-1) ?? "", /assets=all$/);
  });
});
