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
import { Changesets } from "../../conventions/Changesets.ts";

// CONSTANTS
const kRoots: string[] = [];
const kWorkspaces = [
  { manifest: { name: "@jolly-pixel/ui" } },
  { manifest: { name: "@jolly-pixel/studio", private: true } },
  { manifest: { name: "@jolly-pixel/desktop", private: true } }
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
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "changesets-"));
  kRoots.push(root);
  fs.mkdirSync(path.join(root, ".changeset"));
  fs.writeFileSync(path.join(root, ".changeset", "README.md"), "Not a changeset");
  fs.writeFileSync(path.join(root, ".changeset", "config.json"), JSON.stringify(config));
  for (const [file, content] of Object.entries(changesets)) {
    fs.writeFileSync(path.join(root, ".changeset", file), content);
  }

  return [...new Changesets(root, kWorkspaces).problems()];
}

describe("Changesets", () => {
  after(() => {
    for (const root of kRoots) {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it("accepts a short summary releasing published packages", () => {
    assert.deepEqual(collectProblems({
      "dialog.md": "---\r\n\"@jolly-pixel/ui\": minor\r\n---\r\n\r\nAdd a `size` to `jolly-dialog`.\r\n"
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
