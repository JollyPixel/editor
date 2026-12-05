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
import { MarkdownDashes } from "../../conventions/MarkdownDashes.ts";

// CONSTANTS
const kRoots: string[] = [];

function collectProblems(
  files: Record<string, string>
): string[] {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "markdown-dashes-"));
  kRoots.push(root);
  for (const [file, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), content);
  }

  return [...new MarkdownDashes(root, Object.keys(files)).problems()];
}

describe("MarkdownDashes", () => {
  after(() => {
    for (const root of kRoots) {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it("reports each Markdown line holding an em dash", () => {
    assert.deepEqual(collectProblems({
      "docs/a.md": "# Title\n\nOne — two\n",
      "src/a.ts": "const a = \"—\";\n"
    }), [
      "docs/a.md:3: replace the em dash with a colon, comma, parentheses or a new sentence"
    ]);
  });

  it("skips generated changelogs and hyphens", () => {
    assert.deepEqual(collectProblems({
      "packages/ui/CHANGELOG.md": "- a — b\n",
      "docs/b.md": "a - b, a – b\n"
    }), []);
  });
});
