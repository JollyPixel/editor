// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, it } from "node:test";

// Import Internal Dependencies
import { MarkdownDashes } from "../../checks/MarkdownDashes.ts";
import { MemoryRepository } from "../helpers/MemoryRepository.ts";

describe("MarkdownDashes", () => {
  it("reports each Markdown line holding an em dash", () => {
    const repository = new MemoryRepository({
      files: {
        "docs/a.md": "# Title\n\nOne — two\n",
        "src/a.ts": "const a = \"—\";\n"
      }
    });

    assert.deepEqual([...new MarkdownDashes(repository).problems()], [
      "docs/a.md:3: replace the em dash with a colon, comma, parentheses or a new sentence"
    ]);
  });

  it("skips generated changelogs and hyphens", () => {
    const repository = new MemoryRepository({
      files: {
        "packages/ui/CHANGELOG.md": "- a — b\n",
        "docs/b.md": "a - b, a – b\n"
      }
    });

    assert.deepEqual([...new MarkdownDashes(repository).problems()], []);
  });
});
