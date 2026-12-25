// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type { Runtime } from "@jolly-pixel/backend.three";

// Import Internal Dependencies
import { StandaloneEditor } from "#src/boot/StandaloneEditor.ts";
import { CAMERA_PREFERENCES } from "#src/preferences/hostPreferences.ts";
import { PeerFollow } from "#src/shell/PeerFollow.ts";
import { EditorVisibility } from "#src/viewport/EditorVisibility.ts";
import { silentLogger } from "../helpers/logs.ts";
import { fakeShell } from "../helpers/shell.ts";
import {
  ASSET_ID,
  OTHER_ASSET_ID,
  StandalonePage,
  editorState,
  launching,
  untilReady
} from "../helpers/standalone.ts";

describe("mountStandalone navigation", () => {
  test("opening another target remounts the editor on the same connection and follows history", async(t) => {
    const page = await StandalonePage.open(t);
    const editor = await page.mount();
    const seen: string[] = [];
    page.contexts[0].preferences.subscribe((scope) => seen.push(`first ${scope}`));

    await page.contexts[0].toolbar.targets?.open(OTHER_ASSET_ID);

    assert.deepEqual(page.disposed, [ASSET_ID]);
    assert.equal(editor.handle.session.target.record.id, OTHER_ASSET_ID);
    assert.equal(editor.handle.session.assets.has(ASSET_ID), false);
    assert.equal(page.connections, 1);
    assert.equal(new URL(location.href).searchParams.get("target"), OTHER_ASSET_ID);
    assert.equal(editorState(), "ready");

    const { preferences } = page.contexts[1];
    preferences.subscribe((scope) => seen.push(`second ${scope}`));
    preferences.assign(CAMERA_PREFERENCES, "invertY", true);
    assert.deepEqual(seen, [`second ${CAMERA_PREFERENCES.name}`]);

    window.history.replaceState(null, "", `/?target=${ASSET_ID}`);
    window.dispatchEvent(new Event("popstate"));
    await untilReady();

    assert.equal(editor.handle.session.target.record.id, ASSET_ID);
    assert.deepEqual(page.disposed, [ASSET_ID, OTHER_ASSET_ID]);
  });
});

describe("mountStandalone under a shell", () => {
  test("a retried mount reports each editor state once, then unsaved changes", async(t) => {
    const page = await StandalonePage.open(t);
    const { shell, posted } = fakeShell();
    window.history.replaceState(null, "", `/?target=${ASSET_ID}`);
    const sources = launching(ASSET_ID, shell);
    const editor = new StandaloneEditor(page.definition(), silentLogger());
    page.own(editor);

    await assert.rejects(
      editor.mount({
        sources,
        connect: () => Promise.reject(new Error("server down"))
      }),
      /server down/
    );
    posted.length = 0;
    await editor.mount({ sources, connect: page.connect });
    editor.handle.session.assets.emit("unsaved", true);

    assert.deepEqual(posted, [
      { type: "jolly-editor-state", state: "booting" },
      { type: "jolly-editor-state", state: "ready" },
      { type: "jolly-unsaved", unsaved: true }
    ]);
  });

  test("follows the project, visibility, person and version the shell pushes", async(t) => {
    const page = await StandalonePage.open(t);
    const layers = { render: [], collision: [] };
    function project(
      regions: string
    ) {
      return {
        layers,
        runtimeOptions: { voxelmap: { regions } }
      };
    }
    const { shell, push } = fakeShell({ project: project("y") });
    let frames = 0;
    const world = {
      context: { runtimeOptions: undefined },
      invalidate: () => {
        frames++;
      }
    };
    await page.mount({ sources: launching(ASSET_ID, shell) }, () => {
      return {
        runtime: {
          world,
          compiledFrame: () => Promise.resolve()
        } as unknown as Runtime
      };
    });

    assert.deepEqual(world.context.runtimeOptions, project("y").runtimeOptions);
    push({ type: "jolly-project", project: project("xy") });
    assert.deepEqual(world.context.runtimeOptions, project("xy").runtimeOptions);
    assert.equal(frames, 2);

    const joined: string[] = [];
    PeerFollow.page.onJoin((personId) => joined.push(personId), t.signal);
    push({ type: "jolly-join-peer", personId: "bob" });
    push({ type: "jolly-visibility", visible: false });
    push({ type: "jolly-follow-peer", personId: "ada" });
    assert.deepEqual(joined, ["bob"]);
    assert.equal(EditorVisibility.page.shown, false);
    assert.equal(PeerFollow.page.personId, "ada");
    push({ type: "jolly-visibility", visible: true });
    push({ type: "jolly-follow-peer", personId: null });

    push({ type: "jolly-view", tag: "v1" });
    await untilReady();
    assert.deepEqual(page.contexts.map(({ launch }) => launch.tag), [null, "v1"]);
  });
});
