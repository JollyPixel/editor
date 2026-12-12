// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  PROJECT_MANIFEST_FILE,
  ProjectManifest
} from "#src/project/ProjectManifest.ts";

// CONSTANTS
const kEditors = [
  {
    name: "voxel-map",
    package: "@jolly-pixel/editor.voxel-map",
    kinds: ["voxelmap"],
    preferences: [],
    sharedPreferences: []
  }
];
const kKinds = [
  {
    kind: "voxelmap",
    label: "Voxel map",
    extension: ".voxelmap.json",
    icon: {
      svg: "<path/>",
      tone: "green"
    },
    capabilities: [
      {
        name: "voxels",
        label: "Voxels",
        events: ["voxel-set", "voxels-patched"]
      }
    ],
    convertsFrom: [],
    extensions: [".voxelmap.json"],
    companions: ["blockset"],
    parts: [],
    preview: "frame" as const
  },
  {
    kind: "blockset",
    label: "Blockset",
    extension: ".blockset.json",
    convertsFrom: [".png"],
    extensions: [".blockset.json"],
    companions: [],
    parts: [],
    maxContentBytes: 2048,
    preview: "server" as const
  }
];
const kKindPackages = [
  {
    name: "@jolly-pixel/asset.voxel-map",
    kinds: ["voxelmap", "blockset"],
    configurable: true,
    sceneComponents: [
      {
        type: "VoxelMap",
        assets: {
          map: "voxelmap"
        }
      }
    ]
  }
];

describe("ProjectManifest", () => {
  test("parses back the JSON it serializes to", () => {
    const manifest = ProjectManifest.parse(JSON.parse(JSON.stringify(
      new ProjectManifest({
        editors: kEditors,
        kinds: kKinds,
        kindPackages: kKindPackages,
        maxContentBytes: 2048
      })
    )));

    assert.deepEqual(manifest.editors, kEditors);
    assert.deepEqual(manifest.kinds, kKinds);
    assert.deepEqual(manifest.kindPackages, kKindPackages);
    assert.equal(manifest.maxContentBytes, 2048);
  });

  test("drops the properties a descriptor does not declare", () => {
    const manifest = ProjectManifest.parse({
      editors: [
        {
          ...kEditors[0],
          dist: "/secret"
        }
      ],
      kinds: [
        {
          ...kKinds[1],
          handler: "code"
        }
      ],
      kindPackages: [],
      maxContentBytes: 2048
    });

    assert.deepEqual(manifest.editors, kEditors);
    assert.deepEqual(manifest.kinds, [kKinds[1]]);
  });

  test("lists the declared and shared scopes of every editor, skipping invalid ones", () => {
    const manifest = new ProjectManifest({
      editors: [
        {
          name: "voxel-map",
          package: "@jolly-pixel/editor.voxel-map",
          kinds: ["voxelmap"],
          preferences: [
            {
              name: "voxel-map",
              label: "Voxel map",
              fields: {
                grid: {
                  type: "boolean",
                  label: "Grid",
                  default: true
                }
              }
            },
            {
              name: "Not Kebab"
            }
          ],
          sharedPreferences: [
            {
              name: "pixel-art",
              label: "Pixel art",
              fields: {
                palette: {
                  type: "boolean",
                  label: "Palette",
                  default: false
                }
              }
            }
          ]
        }
      ],
      kinds: [],
      kindPackages: [],
      maxContentBytes: 2048
    });
    const [voxelMap] = manifest.editorScopes();

    assert.deepEqual(voxelMap.scopes.map((scope) => scope.name), ["voxel-map"]);
    assert.deepEqual(voxelMap.shared.map((scope) => scope.name), ["pixel-art"]);
  });

  test("names the manifest file it rejects", () => {
    const invalid: unknown[] = [
      null,
      { editors: kEditors },
      {
        editors: [{ name: "pixel-art", kinds: "pixelart" }],
        kinds: []
      },
      {
        editors: [],
        kinds: [{ kind: "voxelmap", label: "Voxel map" }]
      },
      {
        editors: [],
        kinds: [{ ...kKinds[1], icon: { tone: "green" } }]
      }
    ];

    for (const value of invalid) {
      assert.throws(
        () => ProjectManifest.parse(value),
        (error) => error instanceof TypeError &&
          error.message.startsWith(`"${PROJECT_MANIFEST_FILE}" is invalid:`)
      );
    }
  });
});
