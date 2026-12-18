// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, it } from "node:test";

// Import Internal Dependencies
import { Changesets } from "../../checks/Changesets.ts";
import { WorkspaceProject } from "../../workspace/WorkspaceProject.ts";
import { MemoryRepository } from "../helpers/MemoryRepository.ts";

// CONSTANTS
const kWorkspaces = [
  new WorkspaceProject("packages/ui", { name: "@jolly-pixel/ui" }),
  new WorkspaceProject("packages/studio", { name: "@jolly-pixel/studio", private: true }),
  new WorkspaceProject("packages/desktop", { name: "@jolly-pixel/desktop", private: true })
];
const kConfig = {
  privatePackages: {
    version: true,
    tag: false
  },
  ignore: ["@jolly-pixel/stud*"]
};

function collectProblems(
  changesets: Record<string, string>,
  config: object = kConfig
): string[] {
  const repository = new MemoryRepository({
    files: {
      ".changeset/README.md": "Not a changeset",
      ".changeset/config.json": JSON.stringify(config),
      ...Object.fromEntries(
        Object.entries(changesets).map(([file, content]) => [`.changeset/${file}`, content])
      )
    },
    workspaces: kWorkspaces
  });

  return [...new Changesets(repository).problems()];
}

describe("Changesets", () => {
  it("accepts a short summary releasing published packages", () => {
    assert.deepEqual(collectProblems({
      "dialog.md": "---\n\"@jolly-pixel/ui\": minor\n---\n\nAdd a `size` to `jolly-dialog`.\n"
    }), []);
  });

  it("accepts the desktop app, released though private", () => {
    assert.deepEqual(collectProblems({
      "updates.md": "---\n\"@jolly-pixel/desktop\": minor\n---\n\nThe app updates itself.\n"
    }), []);
  });

  it("refuses private and unknown packages", () => {
    assert.deepEqual(collectProblems({
      "shell.md": "---\n\"@jolly-pixel/studio\": patch\n'@jolly-pixel/gone': minor\n---\n\nFix.\n"
    }), [
      ".changeset/shell.md: @jolly-pixel/studio is private and never released: remove it from the changeset",
      ".changeset/shell.md: @jolly-pixel/gone is not a workspace package"
    ]);
  });

  it("refuses a summary over 300 characters", () => {
    const [problem] = collectProblems({
      "long.md": `---\n"@jolly-pixel/ui": minor\n---\n\n${"word ".repeat(61)}\n`
    });

    assert.match(problem, /^\.changeset\/long\.md: the summary has 304 characters/);
  });

  it("refuses a config that does not version private packages", () => {
    assert.deepEqual(collectProblems({}, {
      ...kConfig,
      privatePackages: false
    }), [
      ".changeset/config.json: set \"privatePackages\": { \"version\": true, \"tag\": false } " +
      "so Changesets versions @jolly-pixel/desktop"
    ]);
  });

  it("refuses a private package missing from ignore", () => {
    assert.deepEqual(collectProblems({}, {
      ...kConfig,
      ignore: []
    }), [
      ".changeset/config.json: @jolly-pixel/studio is private and never released: add it to \"ignore\""
    ]);
  });

  it("refuses an ignore pattern matching the desktop app", () => {
    assert.deepEqual(collectProblems({}, {
      ...kConfig,
      ignore: ["@jolly-pixel/studio", "@jolly-pixel/desk*"]
    }), [
      ".changeset/config.json: @jolly-pixel/desktop is released: remove it from \"ignore\""
    ]);
  });

  it("refuses a changeset without frontmatter", () => {
    assert.deepEqual(collectProblems({ "bare.md": "Fix things.\n" }), [
      ".changeset/bare.md: missing the --- frontmatter that lists the released packages"
    ]);
  });
});
