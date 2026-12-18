// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  describe,
  it
} from "node:test";

// Import Internal Dependencies
import { CodeFile } from "../../loc/CodeFile.ts";

describe("CodeFile", () => {
  it("counts the non-blank lines", () => {
    assert.equal(CodeFile.parse("packages/ui/src/a.ts", "a\r\n\r\n  \nb\n")?.lines, 2);
  });

  it("leaves out binaries, lockfiles and changelogs", () => {
    for (const path of ["packages/ui/docs/banner.png", "docs/pnpm-lock.yaml", "packages/ui/CHANGELOG.md"]) {
      assert.equal(CodeFile.parse(path, "a"), null, path);
    }
  });

  it("separates Lit styles from TypeScript", () => {
    assert.equal(CodeFile.parse("packages/ui/src/Dock.styles.ts", "")?.kind, "Lit styles (.styles.ts)");
    assert.equal(CodeFile.parse("packages/ui/src/Dock.ts", "")?.kind, "TypeScript (.ts)");
  });

  it("names the workspace that holds the file", () => {
    assert.equal(CodeFile.parse("packages/ui/src/a.ts", "")?.workspace, "packages/ui");
    assert.equal(CodeFile.parse("packages/editors/scene/src/a.ts", "")?.workspace, "packages/editors/scene");
    for (const path of ["scripts/loc/report.ts", "packages/assets/README.md", "packages/editors/README.md"]) {
      assert.equal(CodeFile.parse(path, "")?.workspace, "(repository root)", path);
    }
  });

  const categories: Record<string, string> = {
    "packages/ui/src/containers/dock/Dock.ts": "Front",
    "packages/editors/scene/src/index.ts": "Front",
    "packages/gate/src/client/page.css": "Front",
    "packages/gate/src/GateServer.ts": "Server",
    "packages/desktop/src/renderer/index.ts": "Front",
    "packages/desktop/src/main/index.ts": "Server",
    "packages/ecs/src/index.ts": "Engine",
    "packages/voxel-renderer/src/index.ts": "Engine",
    "packages/assets/scene/src/index.ts": "Asset formats",
    "packages/color/src/index.ts": "Shared libraries",
    "packages/unknown/src/index.ts": "Unsorted",
    "packages/ui/test/dock/Dock.spec.ts": "Tests",
    "packages/ui/test/fixtures/page.md": "Tests",
    "packages/server/src/testing/index.ts": "Tests",
    "packages/network/docs/testing/FakeNetwork.md": "Docs",
    "scripts/test/loc/CodeFile.spec.ts": "Tests",
    "packages/e2e/src/index.ts": "Tests",
    "packages/e2e/README.md": "Docs",
    "packages/ui/docs/dock.md": "Docs",
    "packages/ui/README.md": "Docs",
    "packages/studio/src/docs/DocsTab.ts": "Front",
    "packages/ui/examples/index.html": "Examples",
    "packages/studio/perf/run.ts": "Benchmarks",
    "packages/ui/package.json": "Tooling",
    "packages/editors/scene/vite.config.ts": "Tooling",
    "scripts/loc/report.ts": "Tooling"
  };
  for (const [path, category] of Object.entries(categories)) {
    it(`files ${path} under ${category}`, () => {
      assert.equal(CodeFile.parse(path, "")?.category, category);
    });
  }
});
