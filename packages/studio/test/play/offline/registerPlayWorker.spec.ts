// Import Node.js Dependencies
import {
  afterEach,
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { Preferences } from "@jolly-pixel/preferences";

// Import Internal Dependencies
import { OfflineUser } from "../../../src/accounts/OfflineUser.ts";
import { awaitPlayWorker } from "../../../src/play/offline/registerPlayWorker.ts";
import { OfflineGameSettings } from "../../../src/project/OfflineGameSettings.ts";

// CONSTANTS
const kNavigator = Object.getOwnPropertyDescriptor(globalThis, "navigator");
const kPage = "http://localhost/studio/play/?offline=game-1";

function workers(
  controller: object | null
): unknown[] {
  const registered: unknown[] = [];
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: {
      serviceWorker: {
        controller,
        ready: Promise.resolve(),
        register: async(url: URL, { scope }: RegistrationOptions) => {
          registered.push([url.href, scope]);
        }
      }
    }
  });

  return registered;
}

function page(
  href: string,
  replace: (url: URL) => void = () => assert.fail()
): Location {
  return { href, replace } as unknown as Location;
}

afterEach(() => {
  if (kNavigator !== undefined) {
    Object.defineProperty(globalThis, "navigator", kNavigator);
  }
});

describe("awaitPlayWorker", () => {
  test("starts at once for a hosted game, or under the worker", async() => {
    const registered = workers(null);
    await awaitPlayWorker(page("http://localhost/studio/play/"));
    workers({});
    await awaitPlayWorker(page(kPage));

    assert.deepEqual(registered, []);
  });

  test("registers the worker, then reloads the page under it", async() => {
    const registered = workers(null);

    const reloaded = await new Promise<URL>((resolve) => {
      void awaitPlayWorker(page(kPage, resolve));
    });

    assert.deepEqual(registered, [
      ["http://localhost/studio/play/sw.js", "http://localhost/studio/play/"]
    ]);
    assert.equal(reloaded.href, `${kPage}&worker=`);
  });

  test("refuses a page without workers, and one that skipped its worker once reloaded", async() => {
    await assert.rejects(awaitPlayWorker(page(kPage)), /needs https or localhost/);
    workers(null);
    await assert.rejects(awaitPlayWorker(page(`${kPage}&worker=`)), /reload the page normally/);
  });
});

describe("OfflineUser", () => {
  test("plays its own session only where a service worker can serve it", () => {
    const game = new OfflineGameSettings("game-1");
    assert.equal(new OfflineUser(new Preferences(), game).playTarget, null);

    workers(null);
    assert.deepEqual(new OfflineUser(new Preferences(), game).playTarget, {
      project: game,
      query: { offline: "game-1" }
    });
  });
});
