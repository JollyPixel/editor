// Import Node.js Dependencies
import path from "node:path";
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  isFileLoadingAllowed,
  resolveConfig
} from "vite";

// Import Internal Dependencies
import { TempFolder } from "../../helpers/tempFolder.ts";
import { voxelMapProject } from "../../helpers/voxelMapProject.ts";

// CONSTANTS
const kFiles = {
  ".jollypixel/accounts.db": false,
  ".jollypixel/accounts.db-wal": false,
  ".jollypixel/events.db": false,
  "maps/overworld.voxelmap.json": false,
  "maps/deep/overworld.blockset.json": false,
  "../other-project/.jollypixel/accounts.db": false,
  "kinds/my-kind/src/index.ts": true,
  "node_modules/my-kind/dist/index.js": true
};

describe("Project.privateFiles", () => {
  for (const [name, skip] of [
    ["project", false],
    ["[team] project (x86)", false],
    ["team\\project", process.platform === "win32" && "backslash is the path separator"]
  ] as const) {
    test(`keeps Vite from serving project state and asset files under "${name}"`, { skip }, async() => {
      await using folder = await TempFolder.create();
      const root = folder.join(name);
      const config = await resolveConfig({
        configFile: false,
        logLevel: "silent",
        root,
        server: {
          fs: {
            allow: [folder.path],
            deny: [...voxelMapProject(root, root).privateFiles]
          }
        }
      }, "serve");

      for (const [file, served] of Object.entries(kFiles)) {
        const location = path.join(root, file).split(path.sep).join("/");

        assert.equal(isFileLoadingAllowed(config, location), served, file);
      }
    });
  }
});
