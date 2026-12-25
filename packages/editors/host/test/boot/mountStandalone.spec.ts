// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";

// Import Third-party Dependencies
import { BINARY_KIND } from "@jolly-pixel/asset-server";

// Import Internal Dependencies
import { mountStandalone } from "#src/boot/mountStandalone.ts";
import { DEBUG_HANDLE } from "#src/boot/StandaloneEditor.ts";
import { IDENTITY_STORAGE_KEY } from "#src/connection/server.ts";
import type { EditorDefinition, EditorHandle } from "#src/contract/EditorDefinition.ts";
import type { EditorLaunch } from "#src/launch/EditorLaunch.ts";
import { LaunchNotFoundError } from "#src/launch/errors/LaunchNotFoundError.ts";
import { EditorRuntime } from "#src/runtime/EditorRuntime.ts";
import { captureLogs } from "../helpers/logs.ts";
import { fakeShell } from "../helpers/shell.ts";
import {
  ASSET_ID,
  OTHER_ASSET_ID,
  StandalonePage,
  editorState,
  launching,
  resetStandalonePage
} from "../helpers/standalone.ts";

function debugHandles(): unknown[] {
  return [DEBUG_HANDLE, "hostTestHandle"].map((name) => Reflect.get(globalThis, name));
}

describe("mountStandalone boot", () => {
  test("walks booting to ready and publishes the handle once ready, in dev only", async(t) => {
    const page = await StandalonePage.open(t);
    const ready = Promise.withResolvers<void>();
    const options = { debugHandle: "hostTestHandle" };

    const pending = page.mount({ ...options, dev: true }, () => {
      return { ready: ready.promise };
    });
    while (page.contexts.length === 0) {
      assert.equal(editorState(), "booting");
      await setImmediate();
    }
    await setImmediate();
    assert.equal(editorState(), "booting");
    assert.deepEqual(debugHandles(), [undefined, undefined]);

    ready.resolve();
    const { handle } = await pending;
    assert.equal(editorState(), "ready");
    assert.deepEqual(debugHandles(), [handle, handle]);
    assert.equal(page.contexts[0].shell, null);

    resetStandalonePage();
    await page.mount(options);
    assert.deepEqual(debugHandles(), [undefined, undefined]);
  });

  test("traces each boot step in order", async(t) => {
    const page = await StandalonePage.open(t);
    const { logger, lines, metas } = captureLogs(["host.boot", "host.session"]);

    await page.mount({ logger });

    assert.deepEqual(lines, [
      "[DEBUG] [host.boot] state booting",
      "[DEBUG] [host.boot] launch started",
      "[DEBUG] [host.boot] launch source read",
      "[DEBUG] [host.boot] launch source read",
      "[DEBUG] [host.boot] launch done",
      "[DEBUG] [host.boot] session started",
      "[DEBUG] [host.session] catalog started",
      "[DEBUG] [host.session] catalog done",
      "[DEBUG] [host.session] target started",
      "[DEBUG] [host.session] target done",
      "[DEBUG] [host.boot] session done",
      "[DEBUG] [host.boot] mount started",
      "[DEBUG] [host.boot] mount done",
      "[DEBUG] [host.boot] ready started",
      "[DEBUG] [host.boot] ready done",
      "[DEBUG] [host.boot] state ready"
    ]);
    assert.deepEqual(metas[lines.indexOf("[DEBUG] [host.session] target started")], {
      kind: BINARY_KIND,
      id: ASSET_ID
    });
    assert.equal(page.contexts[0].logger.namespace, "editor");
  });

  test("rejects before any session when no launch source names a target", async(t) => {
    const page = await StandalonePage.open(t);

    await assert.rejects(page.mount({ sources: [] }), LaunchNotFoundError);
    assert.deepEqual([page.connections, page.contexts.length], [0, 0]);
    assert.equal(editorState(), "failed");
  });

  test("a failed step is named and releases the session, the handle and the page", async(t) => {
    const error = new Error("boot failed");
    const failures: [
      step: string,
      disposed: string[],
      (page: StandalonePage) => EditorDefinition<EditorHandle>
    ][] = [
      ["mount", [], (page) => page.definition(() => {
        throw error;
      })],
      ["mount", [], (page) => {
        return {
          ...page.definition(),
          createRuntime: () => EditorRuntime.create("#missing-canvas")
        };
      }],
      ["ready", [ASSET_ID], (page) => page.definition(() => {
        return { ready: Promise.reject(error) };
      })]
    ];
    for (const [step, disposed, define] of failures) {
      const page = await StandalonePage.open(t);
      const { logger, lines, metas } = captureLogs(["host.boot"]);
      const thrown: unknown[] = [];

      await mountStandalone(define(page), {
        sources: launching(ASSET_ID),
        connect: page.connect,
        dev: true,
        logger
      }).catch((reason: unknown) => thrown.push(reason));
      await setImmediate();

      assert.match(String(thrown[0]), /boot failed|missing-canvas/);
      assert.deepEqual(lines.slice(-2), [
        `[ERROR] [host.boot] ${step} failed`,
        "[DEBUG] [host.boot] state failed"
      ]);
      assert.equal(metas.at(-2)?.error, thrown[0]);
      assert.deepEqual(page.disposed, disposed, step);
      assert.equal(page.destroyed, 1, step);
      assert.equal(editorState(), "failed");
      assert.deepEqual(debugHandles(), [undefined, undefined]);
      assert.equal(document.querySelector("jolly-console"), null);
    }
  });

  test("a page kept in the back/forward cache leaves its rooms and reloads when restored", async(t) => {
    const page = await StandalonePage.open(t);
    const reload = t.mock.method(location, "reload", () => undefined);
    await page.mount();

    window.dispatchEvent(Object.assign(new Event("pagehide"), { persisted: true }));
    window.dispatchEvent(Object.assign(new Event("pageshow"), { persisted: true }));
    await setImmediate();

    assert.deepEqual(page.disposed, [ASSET_ID]);
    assert.equal(page.destroyed, 1);
    assert.ok(reload.mock.callCount() >= 1);
  });

  test("hands the editor the console mounted on the page, unless a shell framed it", async(t) => {
    const page = await StandalonePage.open(t);
    await page.mount({ sources: launching(ASSET_ID, fakeShell().shell) });
    await page.mount();
    const [framed, { commands }] = page.contexts;

    const opened = Promise.withResolvers<void>();
    commands.subscribe("opened", opened.resolve);
    framed.commands.open();
    commands.open();
    await opened.promise;

    const elements = document.querySelectorAll("jolly-console");
    assert.equal(elements.length, 1);
    assert.equal(elements[0].console, commands);
    for (const name of ["theme", "density"]) {
      assert.notEqual(commands.registry.resolveVariable(name), undefined);
      assert.equal(framed.commands.registry.resolveVariable(name), undefined);
    }
  });
});

describe("mountStandalone page query", () => {
  test("stores the username query param as the identity in dev only", async(t) => {
    const page = await StandalonePage.open(t);
    window.history.replaceState(null, "", "/?username=Ada");

    for (const [dev, stored] of [[false, null], [true, "Ada"]] as const) {
      await page.mount({ dev });
      assert.equal(sessionStorage.getItem(IDENTITY_STORAGE_KEY), stored);
    }
  });

  test("opens the query target while the launch is read, keeping the connection for another", async(t) => {
    for (const target of [ASSET_ID, OTHER_ASSET_ID]) {
      const page = await StandalonePage.open(t);
      window.history.replaceState(null, "", `/?target=${ASSET_ID}`);
      const launch = Promise.withResolvers<EditorLaunch | undefined>();

      const mounting = page.mount({
        sources: [{ read: () => launch.promise }]
      });
      await setImmediate();
      assert.equal(page.connections, 1);
      launch.resolve(await launching(target)[0].read());
      const { session } = (await mounting).handle;
      await setImmediate();

      assert.equal(session.target.record.id, target);
      assert.equal(session.assets.has(ASSET_ID), target === ASSET_ID);
      assert.equal(page.connections, 1);
    }
  });

  test("views the tag of the page URL only for the target it names", async(t) => {
    const page = await StandalonePage.open(t);

    for (const target of [ASSET_ID, OTHER_ASSET_ID]) {
      window.history.replaceState(null, "", `/?target=${target}&tag=v1`);
      await page.mount();
    }

    assert.deepEqual(page.contexts.map(({ launch }) => launch.tag), ["v1", null]);
  });
});
