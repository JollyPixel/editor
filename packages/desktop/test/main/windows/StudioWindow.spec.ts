// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, it } from "node:test";

// Import Third-party Dependencies
import { EDITOR_WINDOW_NAME_PREFIX } from "@jolly-pixel/editor.host/window-name";

// Import Internal Dependencies
import { studioWindowFactory } from "../../../src/main/windows/StudioWindow.ts";
import {
  FakeDesktop,
  FakePlacement,
  SCREEN,
  type FakeFrame
} from "../../helpers/FakeStudioFrame.ts";

// CONSTANTS
const kStudio = "http://127.0.0.1:4100/";
const kPartition = "persist:local";
const kEditorFrame = `${EDITOR_WINDOW_NAME_PREFIX}scene`;

function openStudio(
  desktop = new FakeDesktop(),
  placement = new FakePlacement()
): { desktop: FakeDesktop; placement: FakePlacement; window: FakeFrame; } {
  studioWindowFactory(desktop, placement)(new URL(kStudio), kPartition);

  return {
    desktop,
    placement,
    window: desktop.windows[0]
  };
}

describe("studioWindowFactory", () => {
  it("loads the studio sandboxed in the session it was given", () => {
    const desktop = new FakeDesktop();
    const studio = studioWindowFactory(desktop, new FakePlacement())(
      new URL(kStudio),
      kPartition
    );
    const [window] = desktop.windows;

    assert.deepEqual(
      {
        ...window.options.webPreferences,
        preload: undefined
      },
      {
        contextIsolation: true,
        sandbox: true,
        nodeIntegration: false,
        preload: undefined,
        partition: kPartition
      }
    );
    assert.equal(window.webContents.url, kStudio);
    window.webContents.url = `${kStudio}p/castle/`;
    assert.equal(studio.url.href, `${kStudio}p/castle/`);
  });

  it("keeps navigation on the studio's origin and sends web and mail links to the system", () => {
    const { desktop, window } = openStudio();
    const contents = window.webContents;

    assert.equal(contents.navigates(`${kStudio}p/castle/`), true);
    for (const target of [
      "http://127.0.0.1:4101/",
      "https://docs.example.com/",
      "mailto:team@example.com"
    ]) {
      assert.equal(contents.navigates(target), false, target);
    }
    assert.equal(contents.navigates("https://docs.example.com/", "will-redirect"), false);
    for (const target of [
      "file:///C:/Windows/System32/calc.exe",
      // oxlint-disable-next-line no-script-url
      "javascript:alert(1)",
      "ms-settings:privacy",
      "not a url"
    ]) {
      assert.equal(contents.navigates(target), false, target);
    }

    assert.deepEqual(desktop.external, [
      "http://127.0.0.1:4101/",
      "https://docs.example.com/",
      "mailto:team@example.com",
      "https://docs.example.com/"
    ]);
  });

  it("gives every popup on the studio's origin the studio's session and guards", () => {
    const { desktop, window } = openStudio();

    const popup = window.webContents.openWindow(`${kStudio}p/castle/`);
    const nested = popup?.webContents.openWindow(`${kStudio}p/forest/`);

    assert.ok(popup && nested);
    assert.equal(nested.options.webPreferences, window.options.webPreferences);
    assert.equal(nested.webContents.navigates("file:///C:/"), false);
    assert.equal(window.webContents.openWindow("https://evil.example.com/"), null);
    assert.deepEqual(desktop.external, ["https://evil.example.com/"]);
  });

  it("opens an editor window where the last one closed and closes it with its studio window", () => {
    const { placement, window } = openStudio();

    const editor = window.webContents.openWindow(`${kStudio}p/castle/`, kEditorFrame);
    assert.ok(editor);
    window.webContents.destroy();

    assert.deepEqual(placement.workAreas, [[SCREEN]]);
    assert.deepEqual(
      {
        x: editor.options.x,
        y: editor.options.y,
        width: editor.options.width,
        height: editor.options.height
      },
      {
        x: 100,
        y: 50,
        width: 800,
        height: 600
      }
    );
    assert.equal(editor.closed, true);
    assert.deepEqual(placement.remembered, [editor.bounds]);
  });

  it("leaves a page with unsaved changes only when the user confirms", () => {
    const { desktop, window } = openStudio();

    assert.equal(window.webContents.leaves(), false);
    desktop.leave = true;
    assert.equal(window.webContents.leaves(), true);
  });

  it("destroys a window whose page fails to load, unless the load was replaced", async() => {
    for (const [code, fails] of [
      ["ERR_CONNECTION_REFUSED", true],
      ["ERR_ABORTED", false]
    ] as const) {
      const desktop = new FakeDesktop();
      desktop.load = Promise.reject(Object.assign(new Error(code), { code }));
      const studio = studioWindowFactory(desktop, new FakePlacement())(
        new URL(kStudio),
        kPartition
      );

      if (fails) {
        await assert.rejects(studio.loaded, new RegExp(`Cannot open ${kStudio} \\(${code}\\)`));
      }
      else {
        await studio.loaded;
      }
      assert.equal(desktop.windows[0].destroyed, fails, code);
    }
  });
});
