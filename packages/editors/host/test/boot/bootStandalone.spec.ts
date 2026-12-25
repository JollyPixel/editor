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
  BINARY_KIND,
  TEXTURE_KIND,
  textureAssetKind
} from "@jolly-pixel/asset-server";
import type { Runtime } from "@jolly-pixel/backend.three";

// Import Internal Dependencies
import {
  bootStandalone,
  type BootStandaloneOptions,
  type OfflineProject
} from "#src/boot/bootStandalone.ts";
import type {
  EditorContext,
  EditorHandle,
  RuntimeEditorContext
} from "#src/contract/EditorDefinition.ts";
import { HOST_PARAMS } from "#src/launch/HostParams.ts";
import { LaunchNotFoundError } from "#src/launch/errors/LaunchNotFoundError.ts";
import { EditorRuntime } from "#src/runtime/EditorRuntime.ts";
import { editorHandle } from "../helpers/editorHandle.ts";
import { withoutWebNavigator } from "../helpers/navigator.ts";
import { fakeParent } from "../helpers/shell.ts";
import { resetStandalonePage } from "../helpers/standalone.ts";
import { stubProperty } from "../helpers/stub.ts";
import { silentLogger } from "../helpers/logs.ts";

function project(
  accepts: string
): OfflineProject {
  const texture = accepts === TEXTURE_KIND;

  return {
    handlers: texture ? [textureAssetKind()] : [],
    seed: {
      [texture ? "textures/atlas.png" : "notes/readme.bin"]: {
        id: `${accepts}-seed`,
        kind: accepts,
        content: () => new Uint8Array([1])
      }
    }
  };
}

function bootPage(
  accepts = BINARY_KIND
) {
  const contexts: EditorContext[] = [];
  const page = {
    contexts,
    reads: 0,
    definition: {
      accepts,
      identity: { title: "never prompted" },
      kinds: [],
      mount: (context: EditorContext): Promise<EditorHandle> => {
        contexts.push(context);

        return Promise.resolve(editorHandle(context.session));
      }
    },
    options: {
      sources: [
        {
          read: () => {
            page.reads++;

            return Promise.resolve(undefined);
          }
        }
      ],
      offline: () => project(accepts),
      logger: silentLogger()
    } satisfies BootStandaloneOptions
  };

  return page;
}

function offer(
  action: string
): HTMLElement | null {
  return document.body.querySelector(`[data-action="${action}"]`);
}

async function answerOffer(
  action: string
): Promise<void> {
  while (offer(action) === null) {
    await setImmediate();
  }
  offer(action)?.click();
}

function recordingRuntimes() {
  const created: EditorRuntime[] = [];
  const runtime = {
    disposed: 0,
    loop: {
      scheduler: { maxFps: Infinity }
    },
    viewHelper: null,
    metrics: { hud: null },
    dispose: () => {
      runtime.disposed++;
    }
  };

  return {
    runtime,
    created,
    createRuntime: (): Promise<EditorRuntime> => {
      created.push(new EditorRuntime(
        runtime as unknown as Runtime,
        HOST_PARAMS.read("")
      ));

      return Promise.resolve(created[0]);
    }
  };
}

describe("bootStandalone", () => {
  withoutWebNavigator();

  afterEach(() => {
    document.body.replaceChildren();
    resetStandalonePage();
  });

  test("mounts offline without asking on the offline query flag or forceOffline", async() => {
    for (const [query, forceOffline] of [["/?offline", false], ["/", true]] as const) {
      window.history.replaceState(null, "", query);
      const page = bootPage();

      const editor = await bootStandalone(page.definition, { ...page.options, forceOffline });
      editor.dispose();

      assert.equal(page.contexts[0].launch.target.value, "binary-seed", query);
      assert.equal(page.reads, 0);
      assert.equal(offer("offline"), null);
    }
  });

  test("an offline page framed by a shell takes its launch and shell channel", async(t) => {
    const { port, push } = fakeParent();
    port.postMessage = () => queueMicrotask(() => push({
      type: "jolly-launch",
      target: "binary-seed"
    }, { origin: location.origin }));
    t.after(stubProperty(window, "parent", port));
    const { contexts, definition, options } = bootPage();

    const editor = await bootStandalone(definition, { ...options, forceOffline: true });
    editor.dispose();

    assert.equal(contexts[0].shell?.origin, location.origin);
    assert.equal(document.body.querySelector("jolly-console"), null);
  });

  test("creates the runtime once and mounts the offline fallback the user picks with it", async() => {
    const { contexts, definition, options } = bootPage();
    const { runtime, created, createRuntime } = recordingRuntimes();
    const received: EditorRuntime[] = [];

    const pending = bootStandalone({
      ...definition,
      createRuntime,
      mount: (context: RuntimeEditorContext) => {
        received.push(context.runtime);

        return definition.mount(context);
      }
    }, options);
    await answerOffer("offline");
    const editor = await pending;
    editor.dispose();

    assert.equal(contexts[0].launch.target.value, "binary-seed");
    assert.equal(created.length, 1);
    assert.deepEqual(received, created);
    assert.equal(runtime.disposed, 0);
  });

  test("retries the online boot until the user cancels, then disposes the runtime", async() => {
    const page = bootPage();
    const { runtime, createRuntime } = recordingRuntimes();

    const pending = bootStandalone({ ...page.definition, createRuntime }, page.options);
    await answerOffer("retry");
    await answerOffer("cancel");

    await assert.rejects(pending, LaunchNotFoundError);
    await setImmediate();
    assert.equal(page.reads, 2);
    assert.equal(page.contexts.length, 0);
    assert.equal(runtime.disposed, 1);
  });

  test("rethrows any other error without offering offline mode", async() => {
    const { definition, options } = bootPage();
    const error = new Error("launch failed");

    await assert.rejects(bootStandalone(definition, {
      ...options,
      sources: [{ read: () => Promise.reject(error) }]
    }), error);
    assert.equal(offer("offline"), null);
  });
});

test("editors of different kinds open side by side on their own seeded offline data", async(t) => {
  for (const accepts of [BINARY_KIND, TEXTURE_KIND]) {
    const { contexts, definition, options } = bootPage(accepts);

    const editor = await bootStandalone(definition, { ...options, forceOffline: true });
    const [{ launch, session }] = contexts;
    t.after(() => session.offline?.reset());
    editor.dispose();

    assert.equal(launch.target.value, `${accepts}-seed`);
  }
});
