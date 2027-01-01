// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { ExportTargets } from "../../../src/shell/export/ExportTargets.ts";
import { GAME_SECTION } from "../../../src/shell/settings/SettingsSections.ts";
import { record } from "../../helpers/assets.ts";

// CONSTANTS
const kScene = record("scene-1", "scene", "scenes/main.scene.json");

function pending(): Promise<never> {
  return Promise.withResolvers<never>().promise;
}

function disabled(
  targets: ExportTargets
): string[] {
  return targets.options()
    .filter((option) => option.disabled === true)
    .map((option) => option.value);
}

describe("ExportTargets", () => {
  const targets = ExportTargets.offeredTo({
    kind: "member",
    exportGame: pending,
    exportProject: pending
  });
  assert.ok(targets);

  test("opens on the target picked last time while it can export", () => {
    for (const [remembered, scene, expected] of [
      ["", kScene, "web"],
      ["", null, "project"],
      ["project", kScene, "project"],
      ["web", null, "project"],
      ["gone", kScene, "web"]
    ] as const) {
      assert.equal(
        targets.initial(remembered, scene).name,
        expected,
        `remembered "${remembered}", scene ${scene?.id}`
      );
    }
  });

  test("blocks the web game until a default scene is set, pointing to its setting", () => {
    const web = targets.find("web");

    assert.equal(web?.blocker(null)?.settingsSection, GAME_SECTION);
    assert.equal(web.blocker(kScene), null);
  });

  test("offers a guest nothing", () => {
    assert.equal(ExportTargets.offeredTo({ kind: "guest" }), null);
  });

  test("offers desktop and android as disabled tiles, and only the web game offline", () => {
    const offline = ExportTargets.offeredTo({
      kind: "offline",
      exportGame: pending
    });
    assert.ok(offline);

    assert.deepEqual(disabled(targets), ["desktop", "android"]);
    assert.deepEqual(disabled(offline), ["desktop", "android", "project"]);
    assert.equal(offline.find("project"), undefined);
    assert.equal(offline.initial("project", kScene).name, "web");
  });
});
