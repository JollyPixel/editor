// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";

// Import Third-party Dependencies
import {
  ScriptDocument,
  TextEdit
} from "@jolly-pixel/asset.script/client";
import {
  Behavior,
  isEditorPreview
} from "@jolly-pixel/ecs";
import type { SceneAssetContext } from "@jolly-pixel/editor.host/scene";

// Import Internal Dependencies
import {
  SceneScripts,
  type SceneScript
} from "#src/sceneComponents/SceneScripts.ts";

// CONSTANTS
const kReference = {
  kind: "script",
  id: "platform"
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

function createScripts() {
  const document = new ScriptDocument();
  document.load(platformSource(9));
  const room = Object.assign(new EventEmitter(), {
    sent: [] as unknown[],
    send(message: unknown) {
      this.sent.push(message);
    }
  });
  let released = 0;
  const session = {
    assets: {
      open: () => {
        return {
          document,
          room,
          ready: Promise.resolve(),
          release: () => {
            released++;
          }
        };
      }
    },
    catalog: {
      record: () => {
        return { path: "scripts/moving-platform.ts" };
      }
    }
  } as unknown as SceneAssetContext;
  let loaded = Promise.withResolvers<void>();
  const scripts = new SceneScripts(session, {
    loaded: () => loaded.resolve()
  });

  return {
    document,
    room,
    scripts,
    released: () => released,
    nextLoad: async() => {
      await loaded.promise;
      loaded = Promise.withResolvers<void>();
    }
  };
}

function compiledPlatform(
  script: SceneScript
): typeof Behavior | undefined {
  const platform = script.module?.MovingPlatform;

  return typeof platform === "function" ? platform as typeof Behavior : undefined;
}

describe("SceneScripts", () => {
  test("resolves one scene script per asset, with the outline the server sends", async() => {
    const { room, scripts, nextLoad } = createScripts();
    const script = scripts.resolve(kReference);

    assert.strictEqual(scripts.resolve(kReference), script);
    assert.strictEqual(script.outline, null);
    await Promise.resolve();
    assert.equal(room.sent.length, 1);

    const outline = { behaviors: [] };
    room.emit("message", { type: "outline", outline });
    await nextLoad();
    assert.deepEqual(script.outline, outline);
    scripts.dispose();
  });

  test("asks for the outline again once the script stops changing", async(context) => {
    context.mock.timers.enable({ apis: ["setTimeout"] });
    const { document, room, scripts } = createScripts();
    scripts.resolve(kReference);
    await Promise.resolve();

    document.edit(TextEdit.between(document.text, platformSource(4)));
    document.edit(TextEdit.between(document.text, platformSource(5)));
    assert.equal(room.sent.length, 1);
    context.mock.timers.runAll();
    assert.equal(room.sent.length, 2);

    document.edit(TextEdit.between(document.text, platformSource(6)));
    scripts.dispose();
    context.mock.timers.runAll();
    assert.equal(room.sent.length, 2);
  });

  test("compiles the module once asked, and again after each edit", async(context) => {
    context.mock.timers.enable({ apis: ["setTimeout"] });
    const { document, scripts, nextLoad } = createScripts();
    const script = scripts.resolve(kReference);

    assert.strictEqual(compiledPlatform(script), undefined);
    script.compile();
    await nextLoad();
    const platform = compiledPlatform(script);
    assert.ok(platform?.prototype instanceof Behavior);
    assert.strictEqual(isEditorPreview(platform), true);

    document.edit(TextEdit.between(document.text, platformSource(4)));
    context.mock.timers.runAll();
    await nextLoad();
    assert.notStrictEqual(compiledPlatform(script), platform);
    scripts.dispose();
  });

  test("releases every script lease it opened", () => {
    const { scripts, released } = createScripts();
    scripts.resolve(kReference);

    scripts.dispose();

    assert.equal(released(), 1);
  });
});
