// Import Node.js Dependencies
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  after,
  describe,
  it
} from "node:test";

// Import Internal Dependencies
import { PathCase } from "../../conventions/PathCase.ts";

// CONSTANTS
const kRoots: string[] = [];

function collectProblems(
  disk: string[],
  tracked: string[]
): string[] {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "path-case-"));
  kRoots.push(root);
  for (const file of disk) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), "");
  }

  return [...new PathCase(root, tracked).problems()];
}

describe("PathCase", () => {
  after(() => {
    for (const root of kRoots) {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it("accepts tracked paths that match the disk, and deleted ones", () => {
    assert.deepEqual(
      collectProblems(["src/Box.ts"], ["src/Box.ts", "src/Removed.ts"]),
      []
    );
  });

  it("reports a case-only rename git has not recorded, once per path", () => {
    const [problem, ...rest] = collectProblems(
      ["src/box/BoxVolume.ts", "src/box/Corner.ts"],
      ["src/Box/BoxVolume.ts", "src/Box/Corner.ts"]
    );

    assert.deepEqual(rest, []);
    assert.match(problem, /git tracks "src\/Box" but the disk has "src\/box"/);
    assert.match(problem, /git mv -f "src\/Box" "src\/box"$/);
  });

  it("reports tracked paths that differ only by case", () => {
    assert.deepEqual(
      collectProblems([], ["src/Foo.ts", "src/foo.ts"]),
      ["paths: \"src/Foo.ts\" and \"src/foo.ts\" differ only by case and collide on Windows and macOS"]
    );
  });
});
