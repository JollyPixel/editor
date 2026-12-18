// Import Node.js Dependencies
import assert from "node:assert/strict";
import path from "node:path";
import { describe, it } from "node:test";

// Import Internal Dependencies
import { WorkspaceDescriptions } from "../../checks/WorkspaceDescriptions.ts";
import { ROOT_DIR } from "../../workspace/root.ts";
import { WorkspaceProject } from "../../workspace/WorkspaceProject.ts";
import { MemoryRepository } from "../helpers/MemoryRepository.ts";

// CONSTANTS
const kBanner = "<p align=\"center\">\n  <img src=\"./docs/banner.png\">\n</p>";

type FileTree = Record<string, string>;

function collectProblems(
  files: FileTree,
  descriptions: Record<string, string | undefined> = {
    "packages/net": "Rooms and peers",
    "packages/assets/map": "`.map.json` worlds"
  }
): string[] {
  const repository = new MemoryRepository({
    files,
    workspaces: Object.entries(descriptions).map(([workspace, description]) => new WorkspaceProject(
      path.join(ROOT_DIR, workspace),
      {
        name: `@jolly-pixel/${workspace === "packages/net" ? "network" : "asset.map"}`,
        description
      }
    ))
  });

  return [...new WorkspaceDescriptions(repository).problems()];
}

const kAligned: FileTree = {
  "README.md": [
    "- [network](./packages/net) - Rooms and peers",
    "- [asset.map](./packages/assets/map) - `.map.json` worlds",
    ""
  ].join("\n"),
  "packages/net/README.md": `${kBanner}\n\nRooms and peers\n\n## About\n`,
  "packages/assets/map/README.md": "# Map\n\n`.map.json` worlds\n\n## About\n"
};

describe("WorkspaceDescriptions", () => {
  it("accepts a root README line and a README opening that repeat the package.json description", () => {
    assert.deepStrictEqual(collectProblems(kAligned), []);
  });

  it("reports a root README line or README opening that differs from the description", () => {
    assert.deepStrictEqual(collectProblems({
      ...kAligned,
      "README.md": [
        "- [network](./packages/net) - Rooms, peers and state sync",
        "- [asset.map](./packages/assets/map) - `.map.json` worlds",
        ""
      ].join("\n"),
      "packages/assets/map/README.md": "# Map\n\n## About\n\n`.map.json` worlds\n"
    }), [
      "README.md: the @jolly-pixel/network line differs from its package.json description",
      "packages/assets/map/README.md: the first paragraph differs from the package.json description"
    ]);
  });

  it("reports a workspace without a description or without a root README line", () => {
    assert.deepStrictEqual(collectProblems({
      ...kAligned,
      "README.md": "- [network](./packages/net) - Rooms and peers\n"
    }, {
      "packages/net": undefined,
      "packages/assets/map": "`.map.json` worlds"
    }), [
      "@jolly-pixel/network: package.json has no description",
      "README.md: no \"- [asset.map](./packages/assets/map) - ...\" line for @jolly-pixel/asset.map"
    ]);
  });
});
