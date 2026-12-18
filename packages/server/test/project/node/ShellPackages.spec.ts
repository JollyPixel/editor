// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { ShellPackages } from "#src/project/node/ShellPackages.ts";

// CONSTANTS
const kShell = new ShellPackages({
  editors: [
    {
      package: "editor.terrain",
      kinds: ["terrain"]
    },
    {
      package: "editor.texture",
      kinds: ["texture"]
    },
    {
      package: "editor.voxel-model",
      kinds: ["voxelmodel"]
    }
  ],
  kinds: [
    {
      kind: "terrain",
      label: "Terrain",
      companions: []
    },
    {
      kind: "texture",
      label: "Texture",
      companions: []
    },
    {
      kind: "voxelmodel",
      label: "Voxel model",
      companions: ["pixelart"]
    },
    {
      kind: "pixelart",
      label: "Pixel art",
      companions: []
    },
    {
      kind: "font",
      label: "Font",
      companions: []
    }
  ],
  kindPackages: [
    {
      name: "asset.terrain",
      kinds: ["terrain"]
    },
    {
      name: "asset.voxel-model",
      kinds: ["voxelmodel"]
    },
    {
      name: "asset.pixel-art",
      kinds: ["pixelart"]
    },
    {
      name: "asset.font",
      kinds: ["font"]
    }
  ]
});

describe("ShellPackages.missingFrom", () => {
  test("brings each missing editor with the kind packages of its kinds and their companions", () => {
    const missing = kShell.missingFrom({
      editors: [],
      kinds: ["asset.font"]
    });

    assert.deepEqual(missing, [
      {
        name: "editor.terrain",
        kinds: ["Terrain"],
        adds: {
          editors: ["editor.terrain"],
          kinds: ["asset.terrain"]
        }
      },
      {
        name: "editor.texture",
        kinds: ["Texture"],
        adds: {
          editors: ["editor.texture"],
          kinds: []
        }
      },
      {
        name: "editor.voxel-model",
        kinds: ["Voxel model"],
        adds: {
          editors: ["editor.voxel-model"],
          kinds: ["asset.voxel-model", "asset.pixel-art"]
        }
      }
    ]);
  });

  test("offers alone a kind package no missing editor brings", () => {
    const missing = kShell.missingFrom({
      editors: ["editor.terrain", "editor.texture", "editor.voxel-model"],
      kinds: ["asset.terrain", "asset.voxel-model", "asset.pixel-art"]
    });

    assert.deepEqual(missing, [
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

  test("offers nothing to a project listing every package", () => {
    assert.deepEqual(
      kShell.missingFrom({
        editors: ["editor.terrain", "editor.texture", "editor.voxel-model"],
        kinds: [
          "asset.terrain",
          "asset.voxel-model",
          "asset.pixel-art",
          "asset.font"
        ]
      }),
      []
    );
  });
});
