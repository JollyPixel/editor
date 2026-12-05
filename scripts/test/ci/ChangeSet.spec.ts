// Import Node.js Dependencies
import assert from "node:assert/strict";
import path from "node:path";
import { describe, it } from "node:test";

// Import Internal Dependencies
import { ChangeSet } from "../../ci/ChangeSet.ts";

describe("ChangeSet.selectors", () => {
  it("selects the workspaces changed since the base and their dependents", () => {
    const changes = new ChangeSet("HEAD~1", ["packages/ui/src/index.ts"], new Set());

    assert.deepEqual(changes.selectors(), ["...[HEAD~1]"]);
  });

  it("adds the importers whose lockfile entries changed", () => {
    const changes = new ChangeSet(
      "HEAD~1",
      ["pnpm-lock.yaml", "packages/ui/package.json"],
      new Set(["packages/ui"])
    );

    assert.deepEqual(changes.selectors(), ["...[HEAD~1]", "...{packages/ui}"]);
  });

  it("selects everything when the lockfile change cannot be attributed", () => {
    const changes = new ChangeSet("HEAD~1", ["pnpm-lock.yaml"], null);

    assert.equal(changes.selectors(), null);
  });

  it("keeps test and docs changes from reaching dependent workspaces", () => {
    const local = [
      "packages/ecs/test/camera/OrbitFlyCamera.spec.ts",
      "packages/editors/scene/test/e2e/smoke.e2e.ts",
      "packages/ecs/docs/components/orbit-fly-camera.md"
    ];
    const shared = [
      "packages/ecs/src/components/camera/orbit-fly/OrbitFlyCamera.ts",
      "packages/editors/host/package.json"
    ];
    function isLocal(
      file: string
    ): boolean {
      return ChangeSet.workspaceLocalPatterns.some(
        (pattern) => path.matchesGlob(file, pattern)
      );
    }

    for (const file of local) {
      assert.ok(isLocal(file), file);
    }
    for (const file of shared) {
      assert.ok(!isLocal(file), file);
    }
  });

  it("selects everything when a shared file or folder changes", () => {
    for (const file of ["package.json", "tsconfig/base.json", "scripts/workspace/root.ts"]) {
      const changes = new ChangeSet("HEAD~1", [file], new Set());

      assert.equal(changes.selectors(), null, file);
    }
  });
});

describe("ChangeSet.touchesDocs", () => {
  it("is true when the site, a package's Markdown or a shared file changes", () => {
    const files = [
      "docs/.vitepress/config.mts",
      "docs/pnpm-lock.yaml",
      "packages/ui/README.md",
      "packages/ecs/docs/components/orbit-fly-camera.md",
      "packages/asset/docs/images/flow.png",
      "pnpm-workspace.yaml",
      ".github/workflows/node.js.yml"
    ];

    for (const file of files) {
      assert.ok(new ChangeSet("HEAD~1", [file], new Set()).touchesDocs(), file);
    }
  });

  it("is false when only package code or tests change", () => {
    const changes = new ChangeSet(
      "HEAD~1",
      ["packages/ui/src/index.ts", "packages/ui/test/button.spec.ts"],
      new Set()
    );

    assert.equal(changes.touchesDocs(), false);
  });
});
