// Import Node.js Dependencies
import {
  afterEach,
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";

// Import Third-party Dependencies
import { BINARY_KIND } from "@jolly-pixel/asset-server";
import type { Runtime } from "@jolly-pixel/backend.three";

// Import Internal Dependencies
import { bootStandalone, type OfflineProject } from "#src/boot/bootStandalone.ts";
import type {
  EditorContext,
  EditorHandle,
  RuntimeEditorContext
} from "#src/contract/EditorDefinition.ts";
import { HOST_PARAMS } from "#src/launch/HostParams.ts";
import { EditorRuntime } from "#src/runtime/EditorRuntime.ts";
import type { RuntimeWidgetHost } from "#src/runtime/RuntimeWidgets.ts";
import type { RenderCap } from "#src/runtime/EnergySaving.ts";
import { EDITOR_STATE_ATTRIBUTE } from "#src/shell/EditorState.ts";
import { LaunchNotFoundError } from "#src/launch/errors/LaunchNotFoundError.ts";
import type { LaunchSource } from "#src/launch/sources/LaunchSource.ts";
import { editorHandle } from "../helpers/editorHandle.ts";
import { withoutWebNavigator } from "../helpers/navigator.ts";
import { silentLogger } from "../helpers/logs.ts";

// CONSTANTS
const kAssetId = "offline-target";

function project(): OfflineProject {
  return {
    handlers: [],
    seed: {
      "notes/readme.bin": {
        id: kAssetId,
        kind: BINARY_KIND,
        content: () => new Uint8Array([1])
      }
    }
  };
}

function definition(
  mounted: Array<string> = []
) {
  return {
    accepts: BINARY_KIND,
    identity: { title: "never prompted" },
    kinds: [],
    mount: (context: EditorContext): Promise<EditorHandle> => {
      mounted.push(context.launch.target.value);

      return Promise.resolve(editorHandle(context.session));
    }
  };
}

function recordingRuntimes() {
  const created: Array<EditorRuntime> = [];
  let disposed = 0;
  const runtime: Pick<Runtime, "dispose"> & Pick<RuntimeWidgetHost, "viewHelper" | "metrics"> & {
    loop: { scheduler: RenderCap; };
  } = {
    loop: {
      scheduler: {
        maxFps: Infinity
      }
    },
    viewHelper: null,
    metrics: {
      hud: null
    },
    dispose: () => {
      disposed++;
    }
  };

  return {
    created,
    disposed: () => disposed,
    create: (): Promise<EditorRuntime> => {
      const editorRuntime = new EditorRuntime(
        runtime as Runtime,
        HOST_PARAMS.read("")
      );
      created.push(editorRuntime);

      return Promise.resolve(editorRuntime);
    }
  };
}

function missingLaunch(
  reads: { count: number; } = { count: 0 }
): Array<LaunchSource> {
  return [
    {
      read: () => {
        reads.count++;

        return Promise.resolve(undefined);
      }
    }
  ];
}

async function answerOffer(
  action: string
): Promise<void> {
  for (;;) {
    const button = document.body.querySelector<HTMLElement>(
      `[data-action="${action}"]`
    );
    if (button !== null) {
      button.click();

      return;
    }
    await setImmediate();
  }
}

describe("bootStandalone", () => {
  withoutWebNavigator();

  afterEach(() => {
    document.documentElement.removeAttribute(EDITOR_STATE_ATTRIBUTE);
    document.body.replaceChildren();
    sessionStorage.clear();
    window.history.replaceState(null, "", "/");
  });

  test("disposes the runtime when the boot fails for good", async() => {
    const runtimes = recordingRuntimes();

    const pending = bootStandalone({
      ...definition(),
      createRuntime: runtimes.create,
      mount: (context: RuntimeEditorContext) => Promise.resolve(
        editorHandle(context.session)
      )
    }, {
      sources: missingLaunch(),
      offline: project,
      logger: silentLogger()
    });
    await answerOffer("cancel");

    await assert.rejects(pending, LaunchNotFoundError);
    await setImmediate();
    assert.equal(runtimes.disposed(), 1);
  });

  test("rethrows any other error without offering offline mode", async() => {
    const error = new Error("launch failed");

    await assert.rejects(
      bootStandalone(definition(), {
        sources: [
          {
            read: () => Promise.reject(error)
          }
        ],
        offline: project,
        logger: silentLogger()
      }),
      error
    );
    assert.equal(document.body.querySelector("[data-action]"), null);
  });
});
