// Import Node.js Dependencies
import {
  afterEach,
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type { Runtime } from "@jolly-pixel/backend.three";

// Import Internal Dependencies
import { StandaloneEditor } from "#src/boot/StandaloneEditor.ts";
import { silentLogger } from "../helpers/logs.ts";
import { EditorLaunch } from "#src/launch/EditorLaunch.ts";
import { parseFrameMessage } from "#src/shell/protocol.ts";
import type { EditorHandle } from "#src/contract/EditorDefinition.ts";
import { editorHandle } from "../helpers/editorHandle.ts";
import {
  SHELL_ORIGIN,
  shellChannel
} from "../helpers/shell.ts";
import {
  ASSET_ID,
  definition,
  openServer,
  resetStandalonePage
} from "../helpers/standalone.ts";

describe("StandaloneEditor", () => {
  afterEach(resetStandalonePage);

  test("writes the project's runtime options to the world of the mounted runtime", async() => {
    const server = await openServer();
    const parent = Object.assign(new MessageChannel().port1, {
      postMessage: () => undefined
    });
    const runtimeOptions = {
      voxelmap: { regions: "y" }
    };
    const layers = { render: [], collision: [] };
    const shell = shellChannel({
      port: parent,
      project: { layers, runtimeOptions }
    });
    let frames = 0;
    const world = {
      context: { runtimeOptions: undefined },
      invalidate: () => {
        frames++;
      }
    };
    const editor = new StandaloneEditor(definition(
      (context): Promise<EditorHandle> => Promise.resolve({
        ...editorHandle(context.session),
        runtime: {
          world,
          compiledFrame: () => Promise.resolve()
        } as unknown as Runtime
      })
    ), silentLogger());
    await editor.mount({
      sources: [
        {
          read: () => Promise.resolve(EditorLaunch.fromTarget(ASSET_ID, shell))
        }
      ],
      connect: () => server.connect()
    });

    assert.deepEqual(world.context.runtimeOptions, runtimeOptions);
    window.dispatchEvent(new MessageEvent("message", {
      source: parent,
      origin: SHELL_ORIGIN,
      data: {
        type: "jolly-project",
        project: {
          layers,
          runtimeOptions: {
            voxelmap: { regions: "xy" }
          }
        }
      }
    }));
    assert.deepEqual(world.context.runtimeOptions, {
      voxelmap: { regions: "xy" }
    });
    assert.equal(frames, 2);

    editor.dispose();
    await server.close();
  });

  test("a retried mount reports each editor state to the shell once", async() => {
    const server = await openServer();
    const posted: unknown[] = [];
    const shell = shellChannel({
      port: { postMessage: (message) => posted.push(message) }
    });
    const sources = [
      {
        read: () => Promise.resolve(EditorLaunch.fromTarget(ASSET_ID, shell))
      }
    ];
    const editor = new StandaloneEditor(definition(
      (context) => Promise.resolve(editorHandle(context.session))
    ), silentLogger());

    await assert.rejects(
      editor.mount({
        sources,
        connect: () => Promise.reject(new Error("server down"))
      }),
      /server down/
    );
    posted.length = 0;
    await editor.mount({
      sources,
      connect: () => server.connect()
    });

    assert.deepEqual(
      posted
        .map(parseFrameMessage)
        .map((message) => message?.type === "jolly-editor-state" && message.state),
      ["booting", "ready"]
    );

    editor.dispose();
    await server.close();
  });
});
