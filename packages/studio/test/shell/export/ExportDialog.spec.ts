// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { BrowserState } from "../../../src/browser/BrowserState.ts";
import { ExportDialog } from "../../../src/shell/export/ExportDialog.ts";
import { ExportTargets } from "../../../src/shell/export/ExportTargets.ts";
import { record } from "../../helpers/assets.ts";
import {
  mount,
  settle
} from "../../helpers/elements.ts";

async function exportDialog(
  scene = true
) {
  const browserState = new BrowserState();
  const dialog = await mount(Object.assign(new ExportDialog(), {
    browserState,
    targets: ExportTargets.offeredTo({
      kind: "offline",
      exportGame: assert.fail
    })
  }));
  void dialog.element.open(
    scene ? record("scene-1", "scene", "scenes/main.scene.json") : null
  );
  await settle(dialog.element);

  return { ...dialog, browserState };
}

describe("ExportDialog", () => {
  test("starts the export with the name and assets chosen, remembering the assets", async() => {
    using dialog = await exportDialog();
    const started: unknown[] = [];
    dialog.element.addEventListener("export-start", ({ exportTarget, request }) => {
      started.push([exportTarget.name, request]);
    });

    dialog.find("jolly-text").dispatchEvent(new CustomEvent("jolly-input", {
      detail: { value: "Quest" }
    }));
    await dialog.change("jolly-checkbox", true);
    await dialog.click("[data-action=export]");

    assert.deepEqual(started, [["web", { fileName: "Quest", assets: "all" }]]);
    assert.equal(dialog.browserState.exportAssets, "all");
  });

  test("sends to the setting that blocks the export", async() => {
    using dialog = await exportDialog(false);
    const sections: unknown[] = [];
    dialog.element.addEventListener("settings-open", ({ section }) => sections.push(section));

    assert.ok(dialog.find("[data-action=export]").hasAttribute("disabled"));
    await dialog.click("[data-action=settings]");

    assert.equal(sections.length, 1);
  });
});
