// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { ShellPackages } from "#src/project/node/ShellPackages.ts";
import { openTestProject } from "../../helpers/testProject.ts";

// CONSTANTS
const kLabels = {
  terrain: "Terrain",
  texture: "Texture",
  voxelmodel: "Voxel model",
  pixelart: "Pixel art",
  font: "Font"
};
const kEditors = ["terrain", "texture", "voxelmodel"];
const kKindPackages = ["terrain", "voxelmodel", "pixelart", "font"];
const kShell = new ShellPackages({
  editors: kEditors.map((kind) => {
    return {
      package: `editor.${kind}`,
      kinds: [kind]
    };
  }),
  kinds: Object.entries(kLabels).map(([kind, label]) => {
    return {
      kind,
      label,
      companions: kind === "voxelmodel" ? ["pixelart"] : []
    };
  }),
  kindPackages: kKindPackages.map((kind) => {
    return {
      name: `asset.${kind}`,
      kinds: [kind]
    };
  })
});

describe("ShellPackages.missingFrom", () => {
  test("offers the packages of the project a shell was compiled from", async() => {
    const shell = ShellPackages.compiledFrom(await openTestProject());

    const missing = shell.missingFrom({
      editors: [],
      kinds: []
    });

    assert.deepEqual(missing.map(({ adds }) => adds), ["voxel-map", "voxel-model"].map((name) => {
      return {
        editors: [`@jolly-pixel/editor.${name}`],
        kinds: [`@jolly-pixel/asset.${name}`]
      };
    }));
  });

  test("brings each missing editor with the kind packages of its kinds and their companions", () => {
    const missing = kShell.missingFrom({
      editors: [],
      kinds: ["asset.font"]
    });

    assert.deepEqual(missing.map(({ name, kinds, adds }) => [name, kinds, adds]), [
      ["editor.terrain", ["Terrain"], { editors: ["editor.terrain"], kinds: ["asset.terrain"] }],
      ["editor.texture", ["Texture"], { editors: ["editor.texture"], kinds: [] }],
      ["editor.voxelmodel", ["Voxel model"], {
        editors: ["editor.voxelmodel"],
        kinds: ["asset.voxelmodel", "asset.pixelart"]
      }]
    ]);
  });

  test("offers alone a kind package no missing editor brings, and nothing once all are listed", () => {
    const editors = kEditors.map((kind) => `editor.${kind}`);
    const kinds = kKindPackages.map((kind) => `asset.${kind}`);

    assert.deepEqual(kShell.missingFrom({ editors, kinds }), []);
    assert.deepEqual(kShell.missingFrom({ editors, kinds: kinds.slice(0, -1) }), [
      {
        name: "asset.font",
        kinds: ["Font"],
        adds: {
          editors: [],
          kinds: ["asset.font"]
        }
      }
    ]);
  });
});
