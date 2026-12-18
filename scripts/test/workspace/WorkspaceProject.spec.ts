// Import Node.js Dependencies
import assert from "node:assert/strict";
import path from "node:path";
import { describe, it } from "node:test";

// Import Internal Dependencies
import { ROOT_DIR } from "../../workspace/root.ts";
import { WorkspaceProject } from "../../workspace/WorkspaceProject.ts";

describe("WorkspaceProject", () => {
  it("gives its path from the repository root with forward slashes", () => {
    const project = new WorkspaceProject(
      path.join(ROOT_DIR, "packages", "assets", "map"),
      { name: "@jolly-pixel/asset.map" }
    );

    assert.equal(project.relativePath, "packages/assets/map");
  });

  it("names its runtime and development dependencies once, without the peer ones", () => {
    const project = new WorkspaceProject(ROOT_DIR, {
      name: "@jolly-pixel/ui",
      dependencies: { lit: "3.0.0" },
      devDependencies: {
        lit: "3.0.0",
        "happy-dom": "21.0.0"
      },
      peerDependencies: { three: "^0.187.0" }
    });

    assert.deepEqual(project.dependencyNames, ["lit", "happy-dom"]);
    assert.deepEqual(new WorkspaceProject(ROOT_DIR, { name: "empty" }).dependencyNames, []);
  });
});
