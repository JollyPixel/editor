// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  canImportHeights,
  canUseTool,
  TERRAIN_CAPABILITY_TABLE
} from "#src/access/TerrainAccess.ts";
import {
  BRUSH_TOOLS,
  type BrushTool
} from "#src/state/SculptSettings.ts";

test("a refused command takes away the tools that write it, and imports without heights or chunks", () => {
  const cases: [denied: string, tools: BrushTool[], importable: boolean][] = [
    ["", [], true],
    ["splat-patched", ["paint"], true],
    ["holes-patched", ["holes"], true],
    ["chunk-added", ["chunks"], false],
    ["heights-patched", ["raise", "smooth", "flatten", "terrace", "ramp"], false]
  ];
  for (const [denied, tools, importable] of cases) {
    const access = TERRAIN_CAPABILITY_TABLE.resolveGrants({
      can: (event) => (event === denied ? "read" : "write")
    });

    assert.deepEqual(BRUSH_TOOLS.filter((tool) => !canUseTool(access, tool)), tools, denied);
    assert.equal(canImportHeights(access), importable, denied);
  }
});
