// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  Behavior,
  isEditorPreview
} from "@jolly-pixel/ecs";

// Import Internal Dependencies
import { SceneScripts } from "#src/sceneComponents/SceneScripts.ts";
import { sceneAssets } from "../helpers/sceneAssets.ts";

// CONSTANTS
const kReference = {
  kind: "script",
  id: "platform"
};
const kScripts = {
  path: "scripts/moving-platform.ts",
  source: platformSource(9),
  open: SceneScripts
};

function platformSource(
  distance: number
): string {
  return `import { Behavior, EditorPreview } from "@jolly-pixel/ecs";

@EditorPreview()
export class MovingPlatform extends Behavior {
  distance = ${distance};
}
`;
}

describe("SceneScripts", () => {
  test("resolves one scene script per asset, with the outline the server sends", async(context) => {
    const { assets, leases, room, nextLoad } = sceneAssets(context, kScripts);
    const script = assets.resolve(kReference);

    assert.strictEqual(assets.resolve(kReference), script);
    assert.strictEqual(script.outline, null);
    assert.strictEqual(assets.gameSignals(kReference), null);
    await Promise.resolve();
    assert.equal(room.sent.length, 1);

    const outline = { behaviors: [], signals: [{ key: "alarm", params: [] }] };
    const ready = assets.ready(kReference);
    room.receive({ type: "outline", outline });
    await nextLoad();
    await ready;
    assert.deepEqual(script.outline, outline);
    assert.deepEqual(assets.gameSignals(kReference), outline.signals);

    assets.dispose();
    assert.deepEqual(leases, { opened: 1, released: 1 });
  });

  test("asks for the outline again once the script stops changing, until disposed", async(context) => {
    const { assets, room, edit } = sceneAssets(context, kScripts);
    assets.resolve(kReference);
    await Promise.resolve();

    edit(platformSource(4));
    edit(platformSource(5));
    assert.equal(room.sent.length, 1);
    context.mock.timers.runAll();
    assert.equal(room.sent.length, 2);

    edit(platformSource(6));
    assets.dispose();
    context.mock.timers.runAll();
    assert.equal(room.sent.length, 2);
  });

  test("asks nothing for a script disposed before it was ready", async(context) => {
    const { assets, room } = sceneAssets(context, kScripts);
    const script = assets.resolve(kReference);

    assets.dispose();
    script.compile();
    await Promise.resolve();

    assert.deepEqual([room.sent, script.module], [[], null]);
  });

  test("compiles the module once asked, and again after each edit", async(context) => {
    const { assets, edit, nextLoad } = sceneAssets(context, kScripts);
    const script = assets.resolve(kReference);

    assert.strictEqual(script.module ?? null, null);
    script.compile();
    await nextLoad();
    const platform = script.module?.MovingPlatform as typeof Behavior;
    assert.ok(platform.prototype instanceof Behavior);
    assert.strictEqual(isEditorPreview(platform), true);

    edit(platformSource(4));
    context.mock.timers.runAll();
    await nextLoad();
    assert.notStrictEqual(script.module?.MovingPlatform, platform);
  });
});
