// Import Node.js Dependencies
import assert from "node:assert/strict";
import path from "node:path";
import { describe, it } from "node:test";

// Import Internal Dependencies
import { AffectedWorkspaces } from "../../ci/AffectedWorkspaces.ts";
import { ROOT_DIR } from "../../workspace/root.ts";
import { WorkspaceProject } from "../../workspace/WorkspaceProject.ts";

// CONSTANTS
const kE2E = { "test:e2e": "playwright test" };
const kWorkspaces = [
  project("packages/asset"),
  project("packages/editors/scene", ["asset", "ui"], kE2E),
  project("packages/studio", ["scene"], kE2E),
  project("packages/ui"),
  project("packages/utils")
];
const kEveryone = ["studio", "scene", "asset", "ui", "utils"];

function project(
  directory: string,
  dependencies: string[] = [],
  scripts: Record<string, string> = {}
): WorkspaceProject {
  return new WorkspaceProject(path.join(ROOT_DIR, directory), {
    name: path.basename(directory),
    scripts,
    devDependencies: Object.fromEntries(dependencies.map((name) => [name, "workspace:*"]))
  });
}

function names(
  affected: AffectedWorkspaces
): string[] {
  return affected.projects.map(({ manifest }) => manifest.name);
}

describe("AffectedWorkspaces.changed", () => {
  it("selects the changed workspaces and their dependents, most dependent first", () => {
    const affected = AffectedWorkspaces.changed(kWorkspaces, ["packages/ui/src/index.ts"]);

    assert.deepEqual(names(affected), ["studio", "scene", "ui"]);
  });

  it("does not mistake a workspace for another whose path starts the same", () => {
    const affected = AffectedWorkspaces.changed(kWorkspaces, ["packages/asset-server/src/index.ts"]);

    assert.deepEqual(names(affected), []);
  });

  it("keeps test and docs changes from reaching dependent workspaces", () => {
    for (const file of ["packages/ui/test/e2e/dock.e2e.ts", "packages/ui/docs/elements/dock.md"]) {
      assert.deepEqual(names(AffectedWorkspaces.changed(kWorkspaces, [file])), ["ui"], file);
    }

    const both = AffectedWorkspaces.changed(
      kWorkspaces,
      ["packages/ui/test/dock.spec.ts", "packages/ui/package.json"]
    );
    assert.deepEqual(names(both), ["studio", "scene", "ui"]);
  });

  it("adds the importers whose lockfile entries changed, and their dependents", () => {
    const affected = AffectedWorkspaces.changed(
      kWorkspaces,
      ["pnpm-lock.yaml"],
      new Set(["packages/editors/scene"])
    );

    assert.deepEqual(names(affected), ["studio", "scene"]);
  });

  it("selects everything when the lockfile change cannot be attributed", () => {
    const affected = AffectedWorkspaces.changed(kWorkspaces, ["pnpm-lock.yaml"], null);

    assert.deepEqual(names(affected), kEveryone);
    assert.equal(affected.docs, false);
  });

  it("selects everything when a shared file or folder changes", () => {
    for (const file of ["package.json", "tsconfig/base.json", "scripts/workspace/tsrs.ts"]) {
      const affected = AffectedWorkspaces.changed(kWorkspaces, [file]);

      assert.deepEqual(names(affected), kEveryone, file);
      assert.equal(affected.docs, true, file);
    }
  });

  it("selects no workspace for a file outside them", () => {
    assert.deepEqual(names(AffectedWorkspaces.changed(kWorkspaces, ["CONTRIBUTING.md"])), []);
  });

  it("builds the docs when the site or a package's Markdown changes, not for code or tests", () => {
    const docs = [
      "docs/.vitepress/config.mts",
      "docs/pnpm-lock.yaml",
      "packages/ui/README.md",
      "packages/asset/docs/images/flow.png",
      "scripts/typecheck/run.ts"
    ];
    for (const file of docs) {
      assert.ok(AffectedWorkspaces.changed(kWorkspaces, [file]).docs, file);
    }

    const code = ["packages/ui/src/index.ts", "packages/ui/test/button.spec.ts"];
    assert.equal(AffectedWorkspaces.changed(kWorkspaces, code).docs, false);
  });
});

describe("AffectedWorkspaces.since", () => {
  it("selects everything, docs included, without a base it can resolve", () => {
    for (const base of [undefined, "", "no-such-ref"]) {
      const affected = AffectedWorkspaces.since(base, kWorkspaces);

      assert.deepEqual(names(affected), kEveryone);
      assert.equal(affected.docs, true);
    }
  });
});

describe("AffectedWorkspaces.e2eSuites", () => {
  it("describes the suites of the affected workspaces, minus the skipped ones", () => {
    const affected = AffectedWorkspaces.changed(kWorkspaces, ["packages/ui/src/index.ts"]);

    assert.deepEqual(affected.e2eSuites(["studio"]), [
      {
        name: "scene",
        filter: "scene",
        artifactPath: "packages/editors/scene/test-results"
      }
    ]);
  });
});
