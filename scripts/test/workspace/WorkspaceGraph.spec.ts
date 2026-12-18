// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, it } from "node:test";

// Import Internal Dependencies
import { WorkspaceGraph } from "../../workspace/WorkspaceGraph.ts";
import {
  WorkspaceProject,
  type PackageManifest
} from "../../workspace/WorkspaceProject.ts";

function project(
  name: string,
  dependencies: PackageManifest["dependencies"] = {},
  devDependencies: PackageManifest["devDependencies"] = {}
): WorkspaceProject {
  return new WorkspaceProject(`packages/${name}`, {
    name,
    dependencies,
    devDependencies
  });
}

const utils = project("utils", { picomatch: "^4.0.0" });
const ui = project("ui", { utils: "workspace:*" });
const editor = project("editor", { ui: "workspace:*" }, { utils: "workspace:*" });
const studio = project("studio", { editor: "workspace:*", server: "workspace:*" });
const server = project("server", { utils: "workspace:*" });

describe("WorkspaceGraph.dependencies", () => {
  it("collects the workspaces a project reaches through dependencies and devDependencies", () => {
    const graph = new WorkspaceGraph([utils, ui, editor, studio, server]);

    assert.deepEqual([...graph.dependencies("studio")].sort(), ["editor", "server", "ui", "utils"]);
    assert.deepEqual([...graph.dependencies("editor")].sort(), ["ui", "utils"]);
  });

  it("ignores packages outside the workspace", () => {
    const graph = new WorkspaceGraph([utils]);

    assert.equal(graph.dependencies("utils").size, 0);
  });

  it("terminates on a dependency cycle", () => {
    const left = project("left", { right: "workspace:*" });
    const right = project("right", { left: "workspace:*" });
    const graph = new WorkspaceGraph([left, right]);

    assert.ok(graph.dependencies("left").has("right"));
  });
});

describe("WorkspaceGraph.mostDependentFirst", () => {
  it("orders projects by how many workspaces they depend on, keeping ties in order", () => {
    const graph = new WorkspaceGraph([utils, ui, editor, studio, server]);
    const names = graph
      .mostDependentFirst([utils, ui, server, editor, studio])
      .map((project) => project.manifest.name);

    assert.deepEqual(names, ["studio", "editor", "ui", "server", "utils"]);
  });
});
