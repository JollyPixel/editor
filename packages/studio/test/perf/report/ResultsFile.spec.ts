// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { ResultsFile } from "../../../perf/report/ResultsFile.ts";
import { TempDir } from "../../helpers/tempDir.ts";

describe("ResultsFile", () => {
  test("reads only the results of the requested kind", async() => {
    const open = [
      { label: "control", editor: "voxel-map", phase: "first" }
    ];
    const steady = [
      { editor: "voxel-map", scenario: "orbit" }
    ];
    await using dir = await TempDir.create({
      "open.json": JSON.stringify({ kind: "open", measurements: open }),
      "steady.json": JSON.stringify({ kind: "steady", measurements: steady })
    });

    assert.deepEqual(ResultsFile.read(dir.root, "open"), open);
    assert.deepEqual(ResultsFile.read(dir.root, "steady"), steady);
    assert.throws(
      () => ResultsFile.read(dir.path("steady.json"), "open"),
      /holds steady results, not open results/
    );
    const legacy = await dir.write("legacy.json", JSON.stringify({ measurements: steady }));
    assert.throws(() => ResultsFile.read(legacy, "open"), /is not a results file/);
  });
});
