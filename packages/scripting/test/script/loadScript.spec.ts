// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  Behavior,
  isEditorPreview
} from "@jolly-pixel/ecs";
import { InputCombination } from "@jolly-pixel/controls";
import {
  ScriptImportError,
  SourceError
} from "@jolly-pixel/scripting";
import { loadScript } from "@jolly-pixel/scripting/three";

// CONSTANTS
const kName = "scripts/moving-platform.ts";
const kPlatform = `import { Behavior, EditorPreview, SceneProperty } from "@jolly-pixel/ecs";
import { Vector3 } from "three";

@EditorPreview()
export class MovingPlatform extends Behavior {
  @SceneProperty({ type: "number", label: "Travel along X" })
  distance: number = 9;

  target = new Vector3();
}
`;

describe("loadScript", () => {
  test("loads behaviors built on the page's own engine modules", async() => {
    const module = await loadScript(kPlatform, kName);
    const { MovingPlatform } = module;

    assert.strictEqual(typeof MovingPlatform, "function");
    assert.ok((MovingPlatform as typeof Behavior).prototype instanceof Behavior);
    assert.strictEqual(isEditorPreview(MovingPlatform as typeof Behavior), true);
  });

  test("links controls to the page's own copy", async() => {
    const module = await loadScript(
      `import { InputCombination as combination } from "@jolly-pixel/controls";\nexport { combination };\n`,
      kName
    );

    assert.strictEqual(module.combination, InputCombination);
  });

  test("refuses a script that imports another script", async() => {
    await assert.rejects(
      loadScript(`import { speed } from "./config.ts";\nexport const twice = speed * 2;\n`, kName),
      ScriptImportError
    );
  });

  test("refuses a module scripts may not import", async() => {
    await assert.rejects(
      loadScript(`import fs from "node:fs";\nexport const read = fs.readFileSync;\n`, kName),
      ScriptImportError
    );
  });

  test("reports a script that fails to compile or to run", async() => {
    await assert.rejects(loadScript("export const = 1;", kName), SourceError);
    await assert.rejects(loadScript(`throw new Error("boom");\n`, kName), SourceError);
  });
});
