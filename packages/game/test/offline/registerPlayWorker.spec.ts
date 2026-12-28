// Import Node.js Dependencies
import {
  afterEach,
  describe,
  mock,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { awaitPlayWorker } from "#src/offline/registerPlayWorker.ts";

// CONSTANTS
const kNavigator = Object.getOwnPropertyDescriptor(globalThis, "navigator");
const kPage = "http://localhost/studio/play/?offline=game-1";

function workers(
  controller: object | null,
  workerStart = 0
): unknown[] {
  const registered: unknown[] = [];
  mock.method(performance, "getEntriesByType", () => [{ workerStart }]);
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
  mock.restoreAll();
  if (kNavigator !== undefined) {
    Object.defineProperty(globalThis, "navigator", kNavigator);
  }
});

describe("awaitPlayWorker", () => {
  test("starts at once for a hosted game, or on a page the worker served", async() => {
    const registered = workers(null);
    await awaitPlayWorker(page("http://localhost/studio/play/"));
    workers({}, 12);
    await awaitPlayWorker(page(kPage));
    workers({});
    await awaitPlayWorker(page(`${kPage}&worker=`));

    assert.deepEqual(registered, []);
  });

  test("registers the worker, then reloads a page it controls but did not serve", async() => {
    for (const controller of [null, {}]) {
      const registered = workers(controller);

      const reloaded = await new Promise<URL>((resolve) => {
        void awaitPlayWorker(page(kPage, resolve));
      });

      assert.deepEqual(registered, [
        ["http://localhost/studio/play/sw.js", "http://localhost/studio/play/"]
      ]);
      assert.equal(reloaded.href, `${kPage}&worker=`);
    }
  });

  test("refuses a page without workers, and one that skipped its worker once reloaded", async() => {
    await assert.rejects(awaitPlayWorker(page(kPage)), /needs https or localhost/);
    workers(null);
    await assert.rejects(awaitPlayWorker(page(`${kPage}&worker=`)), /reload the page normally/);
  });
});
