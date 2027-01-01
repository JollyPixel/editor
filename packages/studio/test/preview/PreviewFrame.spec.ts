// Import Node.js Dependencies
import {
  describe,
  test,
  type TestContext
} from "node:test";
import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";

// Import Third-party Dependencies
import { parseLaunchMessage } from "@jolly-pixel/editor.host";

// Import Internal Dependencies
import { PreviewFrame } from "../../src/preview/PreviewFrame.ts";
import {
  FRAME_ORIGIN,
  postFrom,
  recordPosts
} from "../helpers/editorFrames.ts";

function heldPreviewFrame(
  context: TestContext
) {
  context.mock.timers.enable({ apis: ["setTimeout"] });
  const container = document.createElement("div");
  const editorsIdle = Promise.withResolvers<void>();
  const calls: string[] = [];
  const previews = new PreviewFrame({
    url: "about:blank",
    share: {
      serve: (connector) => {
        calls.push("serve");

        return () => connector.close();
      }
    },
    identity: () => null,
    socket: new URL("ws://localhost/ws"),
    onRefused: () => calls.push("refused"),
    container,
    launchOrigin: FRAME_ORIGIN,
    editorsIdle: () => editorsIdle.promise
  });
  const rendered = previews.preview("map");
  rendered.catch(() => undefined);

  return {
    previews,
    rendered,
    container,
    calls,
    editorsIdle,
    async wait(
      ms: number
    ): Promise<void> {
      context.mock.timers.tick(ms);
      await setImmediate();
    },
    [Symbol.dispose]: () => previews.dispose()
  };
}

describe("PreviewFrame", () => {
  test("starts its frame once the selection settles and editors are idle", async(context) => {
    using held = heldPreviewFrame(context);

    await held.wait(400);
    assert.equal(held.container.childElementCount, 0);
    held.editorsIdle.resolve();
    await setImmediate();
    assert.equal(held.container.childElementCount, 1);
  });

  test("starts no frame once disposed", async(context) => {
    using held = heldPreviewFrame(context);

    held.previews.dispose();
    held.editorsIdle.resolve();
    await held.wait(400);
    assert.equal(held.container.childElementCount, 0);
  });

  test("starts its frame after 5 s when an editor never reports ready", async(context) => {
    using held = heldPreviewFrame(context);

    await held.wait(400);
    await held.wait(4_999);
    assert.equal(held.container.childElementCount, 0);
    await held.wait(1);
    assert.equal(held.container.childElementCount, 1);
  });

  test("launches its frame when ready, and closes it with what it renders", async(context) => {
    using held = heldPreviewFrame(context);
    held.editorsIdle.resolve();
    await held.wait(400);
    document.body.append(held.container);
    const frame = held.container.querySelector("iframe")?.contentWindow ?? null;
    const posted = recordPosts(frame);

    postFrom(frame, { type: "jolly-ready" });
    postFrom(frame, { type: "jolly-session-refused" });
    held.previews.notifySessionRenewed();

    assert.deepEqual(held.calls, ["serve", "refused"]);
    assert.ok(parseLaunchMessage(posted[0]));
    assert.deepEqual(posted.at(-1), { type: "jolly-session-renewed" });
    held.previews.dispose();
    await assert.rejects(held.rendered, /The preview frame closed/);
    held.container.remove();
  });
});
