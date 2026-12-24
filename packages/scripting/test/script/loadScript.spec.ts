// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  Behavior,
  isEditorPreview
} from "@jolly-pixel/ecs";
import {
  ScriptImportError,
  SourceError
} from "@jolly-pixel/scripting";
import { loadScript } from "@jolly-pixel/scripting/three";

// CONSTANTS
const kName = "scripts/moving-platform.ts";
const kModules = [
  "@jolly-pixel/ecs",
  "@jolly-pixel/backend.three",
  "@jolly-pixel/controls",
  "@jolly-pixel/physics",
  "@jolly-pixel/physics/ecs",
  "three",
  "three/webgpu",
  "three/tsl"
];

describe("loadScript", () => {
  test("loads behaviors built on the page's own engine", async() => {
    const module = await loadScript(`
      import { Behavior, EditorPreview, SceneProperty } from "@jolly-pixel/ecs";

      export const url = import.meta.url;

      @EditorPreview()
      export class MovingPlatform extends Behavior {
        @SceneProperty({ type: "number", label: "Travel along X" })
        distance: number = 9;
      }
    `, kName);
    const MovingPlatform = module.MovingPlatform as typeof Behavior;

    assert.ok(MovingPlatform.prototype instanceof Behavior);
    assert.strictEqual(isEditorPreview(MovingPlatform), true);
  });

  test("links every module a script may import to the page's own copy", async() => {
    const linked = await loadScript(
      kModules.map((specifier, index) => `export * as m${index} from "${specifier}";`).join("\n"),
      kName
    );

    for (const [index, specifier] of kModules.entries()) {
      const page = await import(specifier === "three" ? "three/webgpu" : specifier);
      const names = Object.keys(page);
      const copy = Object(linked[`m${index}`]);

      assert.ok(names.length > 0);
      assert.deepEqual(names.filter((name) => !Object.is(copy[name], page[name])), [], specifier);
    }
  });

  test("refuses a script it cannot link, compile or run", async() => {
    const cases: Array<[source: string, type: Function, message: RegExp]> = [
      ["import { a } from \"./config.ts\";\na;", ScriptImportError, /import no other script/],
      ["import fs from \"node:fs\";\nfs;", ScriptImportError, /^"node:fs" cannot be imported/],
      ["await import(\"three\");", ScriptImportError, /dynamically/],
      ["import { missing } from \"three\";\nmissing;", SourceError, /'missing'$/],
      ["export const = 1;", SourceError, /\(1:14\)$/],
      ["throw new Error(\"boom\");\nexport {};", SourceError, /^boom \(1:7\)$/]
    ];

    for (const [source, type, message] of cases) {
      await assert.rejects(
        loadScript(source, kName),
        (error: Error) => error.constructor === type && message.test(error.message),
        source
      );
    }
  });
});
