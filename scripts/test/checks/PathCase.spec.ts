// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, it } from "node:test";

// Import Internal Dependencies
import { PathCase } from "../../checks/PathCase.ts";
import { MemoryRepository } from "../helpers/MemoryRepository.ts";

function collectProblems(
  disk: string[],
  tracked: string[]
): string[] {
  const repository = new MemoryRepository({
    files: Object.fromEntries(disk.map((file) => [file, ""])),
    tracked
  });

  return [...new PathCase(repository).problems()];
}

describe("PathCase", () => {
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
