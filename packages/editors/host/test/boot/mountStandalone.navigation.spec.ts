// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { PeerFollow } from "@jolly-pixel/ui/network";

// Import Internal Dependencies
import { StandaloneEditor } from "#src/boot/StandaloneEditor.ts";
import type { EditorRuntime } from "#src/runtime/EditorRuntime.ts";
import { CAMERA_PREFERENCES } from "#src/preferences/hostPreferences.ts";
import { EditorVisibility } from "#src/viewport/EditorVisibility.ts";
import { silentLogger } from "../helpers/logs.ts";
import {
  ask,
  fakeShell
} from "../helpers/shell.ts";
import {
  ASSET_ID,
  OTHER_ASSET_ID,
  StandalonePage,
  editorState,
  launching,
  untilReady
} from "../helpers/standalone.ts";

function hostedRuntime(
  name: string
) {
  const applied: unknown[] = [];
  const runtime = {
    profiler: { toggle: () => undefined },
    widgets: { mounted: () => false },
    follow: () => undefined,
    applyOptions: (options: unknown) => applied.push(options),
    capture: async() => name,
    snapshot: async() => new TextEncoder().encode(name),
    dispose: () => undefined
  } as unknown as EditorRuntime;

  return { applied, runtime };
}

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
    const { applied, runtime } = hostedRuntime("preview");
    await page.mount({ sources: launching(ASSET_ID, shell) }, () => {
      return { hostedRuntime: runtime };
    });

    push({ type: "jolly-project", project: project("xy") });
    assert.deepEqual(applied, [
      project("y").runtimeOptions,
      project("xy").runtimeOptions
    ]);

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

  test("captures the runtime the host created, else the handle's, else refuses", async(t) => {
    const page = await StandalonePage.open(t);
    const created = hostedRuntime("created");
    const preview = hostedRuntime("preview");
    const captured: unknown[] = [];
    for (const definition of [
      {
        ...page.definition(() => {
          return { hostedRuntime: preview.runtime };
        }),
        createRuntime: async() => created.runtime
      },
      page.definition(() => {
        return { hostedRuntime: preview.runtime };
      }),
      page.definition()
    ]) {
      const { shell, push } = fakeShell();
      const editor = new StandaloneEditor(definition, silentLogger());
      page.own(editor);
      await editor.mount({
        sources: launching(ASSET_ID, shell),
        connect: page.connect
      });
      captured.push(
        await ask(push, { type: "jolly-profile-capture", frames: 1 }),
        await ask(push, { type: "jolly-snapshot", size: 8 })
      );
    }

    const refused = {
      error: "This editor has no runtime: it renders nothing.",
      result: null
    };
    assert.deepEqual(captured, [
      { error: null, result: "created" },
      { error: null, result: new TextEncoder().encode("created") },
      { error: null, result: "preview" },
      { error: null, result: new TextEncoder().encode("preview") },
      refused,
      refused
    ]);
  });
});
