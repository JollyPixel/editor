// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  init as initLexer,
  parse
} from "es-module-lexer";
import { AssetPath } from "@jolly-pixel/asset";
import {
  AssetKindRegistry,
  InvalidAssetFileError,
  type AssetKindHandler
} from "@jolly-pixel/asset-server";
import { ScriptImportError } from "@jolly-pixel/scripting";
import { loadShader } from "@jolly-pixel/scripting/three";

// Import Internal Dependencies
import {
  ASSET_KINDS,
  SCRIPT_KIND,
  SHADER_KIND,
  TEXT_KIND,
  scriptAssetKind,
  shaderAssetKind,
  textAssetKind,
  type ScriptText
} from "#src/index.ts";
import { TextEdit } from "#src/model/TextEdit.ts";

type TextHandler = AssetKindHandler<ScriptText, any, any>;

// CONSTANTS
const kEncoder = new TextEncoder();
const kDecoder = new TextDecoder();
const kEngineStub = [
  "export class Behavior {}",
  "export function SceneProperty(options) {",
  "  return (value, context) => {",
  "    globalThis.decorated.push([context.kind, context.name, options.type]);",
  "  };",
  "}"
].join("\n");

function load(
  handler: TextHandler,
  file: string
): ScriptText {
  const state = handler.create("asset");
  handler.load(state, kEncoder.encode(file));

  return state;
}

async function build(
  handler: TextHandler,
  source: string
): Promise<string> {
  assert.ok(handler.build);

  return kDecoder.decode(
    await handler.build.build(load(handler, source), kEncoder.encode(source))
  );
}

function importWithEngineStub(
  code: string
): Promise<Record<string, any>> {
  const linked = code.replaceAll(
    "\"@jolly-pixel/ecs\"",
    JSON.stringify(`data:text/javascript,${encodeURIComponent(kEngineStub)}`)
  );

  return import(`data:text/javascript,${encodeURIComponent(linked)}`);
}

describe("text files", () => {
  test("resolve to shaders for TSL, scripts for other code and text for the rest", () => {
    const registry = new AssetKindRegistry(ASSET_KINDS.handlers({}));

    for (const [path, kind] of [
      ["scripts/Player.ts", SCRIPT_KIND],
      ["scripts/legacy.js", SCRIPT_KIND],
      ["shaders/Water.tsl.ts", SHADER_KIND],
      ["README.md", TEXT_KIND],
      ["config/game.json", TEXT_KIND],
      ["config/ci.yml", TEXT_KIND],
      ["ui/menu.html", TEXT_KIND]
    ]) {
      assert.equal(registry.resolve(path).kind, kind, path);
    }
  });

  test("start empty, and are empty again once cleared", async() => {
    const handler = textAssetKind();
    const state = load(handler, "notes");
    handler.clear(state);

    for (const empty of [handler.create("new"), state]) {
      assert.equal((await handler.serialize(empty)).byteLength, 0);
    }
  });

  test("are edited with LF and saved with the line ending the file had", async() => {
    const handler = scriptAssetKind();

    for (const [file, saved] of [
      ["a\r\nb\r\n", "a\r\nnew\r\nb\r\n"],
      ["a\nb\n", "a\nnew\nb\n"],
      ["a\r\nb\nc", "a\r\nnew\r\nb\r\nc"],
      ["a\rb\r", "a\nnew\nb\n"]
    ]) {
      const state = load(handler, file);
      state.edit(TextEdit.insertion(2, "new\n"));

      assert.ok(!state.text.includes("\r"), file);
      assert.equal(kDecoder.decode(await handler.serialize(state)), saved, file);
    }
  });

  test("refuse content that is not UTF-8", () => {
    const handler = scriptAssetKind();

    assert.throws(
      () => handler.load(handler.create("a"), new Uint8Array([0xff, 0xfe, 0x00])),
      InvalidAssetFileError
    );
  });
});

describe("templates", () => {
  test("a new script declares a behavior named after its file", () => {
    for (const [path, behavior] of [
      ["scripts/player.ts", "PlayerBehavior"],
      ["scripts/enemy-spawner.ts", "EnemySpawnerBehavior"],
      ["scripts/New script-2.ts", "NewScript2Behavior"],
      ["scripts/PlayerBehavior.ts", "PlayerBehavior"],
      ["scripts/behavior.ts", "NewBehavior"],
      ["scripts/2d camera.js", "_2dCameraBehavior"],
      ["scripts/élan.ts", "ÉlanBehavior"]
    ]) {
      const { text } = scriptAssetKind().create("new", new AssetPath(path));

      assert.ok(text.includes(`export class ${behavior} extends Behavior {`), path);
    }
  });

  test("a new script builds into its awake and start phases", async() => {
    const handler = scriptAssetKind();
    const { text } = handler.create("new", new AssetPath("scripts/player.ts"));
    const { PlayerBehavior } = await importWithEngineStub(await build(handler, text));

    assert.equal(typeof PlayerBehavior.prototype.awake, "function");
    assert.equal(typeof PlayerBehavior.prototype.start, "function");
  });

  test("a new shader compiles to a standard material", async() => {
    const { text } = shaderAssetKind().create("new");
    const shader = await loadShader(text, "shaders/Water.tsl.ts");

    assert.equal(shader.createMaterial().material.type, "MeshStandardNodeMaterial");
  });
});

describe("build", () => {
  test("runs property decorators as standard decorators", async() => {
    const code = await build(scriptAssetKind(), [
      "import { Behavior, SceneProperty } from \"@jolly-pixel/ecs\";",
      "export class Mover extends Behavior {",
      "  @SceneProperty({ type: \"number\" })",
      "  speed = 1;",
      "}"
    ].join("\n"));
    const decorated: unknown[] = [];
    Reflect.set(globalThis, "decorated", decorated);
    const { Mover } = await importWithEngineStub(code);
    Reflect.deleteProperty(globalThis, "decorated");

    assert.deepEqual(decorated, [["field", "speed", "number"]]);
    assert.equal(new Mover().speed, 1);
  });

  test("keeps the imports used as values and drops the ones used as types", async() => {
    const code = await build(scriptAssetKind(), [
      "import { Behavior } from \"@jolly-pixel/ecs\";",
      "import type { Enemy } from \"./Enemy.ts\";",
      "import { Target } from \"../ai/Target.ts\";",
      "import { Path } from \"./Path.ts\";",
      "export class Hunter extends Behavior {",
      "  enemy: Enemy | null = null;",
      "  path: Path | null = null;",
      "  target = new Target();",
      "}"
    ].join("\n"));
    await initLexer();

    assert.deepEqual(
      parse(code)[0].map(({ specifier }) => specifier),
      ["@jolly-pixel/ecs", "../ai/Target.ts"]
    );
  });

  test("refuses an import the game does not provide, naming it", async() => {
    const cases: Array<[TextHandler, string, string]> = [
      [scriptAssetKind(), "import { chunk } from \"lodash\";\nchunk;", "\"lodash\""],
      [scriptAssetKind(), "await import(\"./Enemy.ts\");", "dynamically"],
      [
        shaderAssetKind(),
        "import { Behavior } from \"@jolly-pixel/ecs\";\nBehavior;",
        "\"@jolly-pixel/ecs\""
      ],
      [shaderAssetKind(), "import { noise } from \"./noise.ts\";\nnoise;", "\"./noise.ts\""]
    ];

    for (const [handler, source, named] of cases) {
      await assert.rejects(
        build(handler, source),
        (error) => error instanceof ScriptImportError && error.message.includes(named),
        source
      );
    }
  });

  test("refuses a syntax error at its line and column", async() => {
    for (const handler of [scriptAssetKind(), shaderAssetKind()]) {
      await assert.rejects(
        build(handler, "export const speed: number = 1;\nexport class {"),
        { name: "SourceError", message: /\(2:\d+\)$/ },
        handler.kind
      );
    }
  });
});
