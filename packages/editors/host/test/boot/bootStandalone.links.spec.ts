// Import Node.js Dependencies
import {
  describe,
  test,
  type TestContext
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  BINARY_KIND,
  LAUNCH_ELEMENT_ID
} from "@jolly-pixel/asset-server";
import { CatalogUnavailableError } from "@jolly-pixel/asset-server/client";

// Import Internal Dependencies
import { bootStandalone } from "#src/boot/bootStandalone.ts";
import { CATALOG_TIMEOUT_MS } from "#src/connection/openCatalog.ts";
import type { EditorContext } from "#src/contract/EditorDefinition.ts";
import { openOfflineBackend } from "#src/offline/shared-tab/openOfflineBackend.ts";
import { editorHandle } from "../helpers/editorHandle.ts";
import { silentLogger } from "../helpers/logs.ts";
import { FakePeerConnection } from "../helpers/offline/fakePeerConnection.ts";
import { resetStandalonePage } from "../helpers/standalone.ts";
import { stubProperty } from "../helpers/stub.ts";
import { recordWebSockets } from "../helpers/webSocket.ts";

function project() {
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

function boot(
  t: TestContext,
  contexts: EditorContext[] = []
) {
  t.after(() => {
    document.body.replaceChildren();
    resetStandalonePage();
  });

  return bootStandalone({
    accepts: BINARY_KIND,
    identity: { title: "never prompted" },
    kinds: [],
    mount: async(context) => {
      contexts.push(context);

      return editorHandle(context.session);
    }
  }, {
    offline: project,
    logger: silentLogger()
  });
}

describe("bootStandalone from a link", () => {
  test("a peer invite opens the asset of its host", async(t) => {
    t.after(stubProperty(globalThis, "RTCPeerConnection", FakePeerConnection));
    const owner = await openOfflineBackend({
      name: "invited",
      project
    });
    t.after(() => owner.close());
    const { offline } = owner.connect();
    const invite = offline?.peers?.invite();
    window.history.replaceState(null, "", invite?.toUrl(location.href).href);

    const contexts: EditorContext[] = [];
    const editor = await boot(t, contexts);
    editor.dispose();

    assert.equal(contexts[0].launch.target.value, "readme");
    assert.equal(contexts[0].session.offline?.canReset, false);
  });

  test("a share link connects with its token, and never falls back to offline", async(t) => {
    const sockets = recordWebSockets(t);
    const launch = document.createElement("script");
    launch.id = LAUNCH_ELEMENT_ID;
    launch.type = "application/json";
    launch.textContent = JSON.stringify({
      target: "map",
      credential: "token1"
    });
    document.body.append(launch);
    t.mock.timers.enable({ apis: ["setTimeout"] });

    const booting = boot(t);
    booting.catch(() => undefined);
    await t.waitFor(() => assert.equal(sockets.length, 1));
    t.mock.timers.tick(CATALOG_TIMEOUT_MS);

    await assert.rejects(booting, CatalogUnavailableError);
    assert.ok(sockets[0].protocols[1].endsWith(btoa("token1")));
    assert.equal(document.querySelector("[data-action=\"offline\"]"), null);
  });

  test("the offline query names the stored project it opens", async(t) => {
    window.history.replaceState(null, "", "/?offline=named");

    const contexts: EditorContext[] = [];
    const editor = await boot(t, contexts);
    const { offline } = contexts[0].session;
    const databases = await indexedDB.databases();
    editor.dispose();
    await offline?.reset();

    assert.ok(databases.some(({ name }) => name?.endsWith("named")));
  });
});
