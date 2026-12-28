// Import Third-party Dependencies
import { defineConfig } from "oxlint";
import { typescriptConfig } from "@openally/config.oxlint";

// Import Internal Dependencies
import voxelRenderer from "./packages/voxel-renderer/oxlint.overrides.ts";
import assetServer from "./packages/asset-server/oxlint.overrides.ts";
import ui, { UI_ELEMENTS } from "./packages/ui/oxlint.overrides.ts";
import physics from "./packages/physics/oxlint.overrides.ts";
import game from "./packages/game/oxlint.overrides.ts";
import server from "./packages/server/oxlint.overrides.ts";
import studio from "./packages/studio/oxlint.overrides.ts";
import desktop from "./packages/desktop/oxlint.overrides.ts";
import ecs from "./packages/ecs/oxlint.overrides.ts";
import e2e from "./packages/e2e/oxlint.overrides.ts";
import cdp from "./packages/cdp/oxlint.overrides.ts";

// CONSTANTS
const kAccessorApis = [
  "getLayoutMap",
  "getNormalBounds",
  "getURL",
  "setAnimationLoop",
  "setWindowOpenHandler"
];
const kFakeAccessorApis = [
  ...kAccessorApis,
  "getImageData",
  "setTargetAtTime",
  "setTransform",
  "setValueAtTime"
];

export default defineConfig(typescriptConfig({
  ignorePatterns: [
    "**/generated/**"
  ],
  env: {
    browser: true
  },
  plugins: ["unicorn"],
  jsPlugins: [
    {
      name: "@jolly-pixel",
      specifier: new URL("./scripts/oxlint/plugin.ts", import.meta.url).href
    }
  ],
  rules: {
    "@stylistic/no-mixed-operators": "off",
    "no-empty": [
      "error", { allowEmptyCatch: true }
    ],
    "max-params": [
      "error", { max: 5 }
    ],
    "unicorn/no-new-array": "error",
    "typescript/no-non-null-assertion": "error",
    "@jolly-pixel/comment-format": "error",
    "@jolly-pixel/err-declared-error": "error",
    "@jolly-pixel/import-rendered-elements": [
      "error", { elements: UI_ELEMENTS }
    ],
    "@jolly-pixel/no-comments": "error",
    "@jolly-pixel/no-of-names": "error",
    "@jolly-pixel/specifier-per-line": "error",
    "@openally/no-enum": "error",
    "@openally/no-ts-private": "error",
    "@openally/params-per-line": "error",
    "@openally/no-get-set-prefix": [
      "error", { allow: kAccessorApis }
    ]
  },
  overrides: [
    {
      files: ["**/bench/**"],
      rules: {
        "max-classes-per-file": "off",
        "no-empty-function": "off"
      }
    },
    {
      files: ["**/test/**"],
      rules: {
        "@openally/no-get-set-prefix": [
          "error", { allow: kFakeAccessorApis }
        ]
      }
    },
    {
      files: ["packages/ui/**", "**/test/**", "**/bench/**"],
      rules: {
        "@jolly-pixel/import-rendered-elements": "off"
      }
    },
    {
      files: ["**/*.spec.ts", "**/*.test.ts"],
      rules: {
        "max-lines": [
          "error", { max: 300 }
        ]
      }
    },
    {
      files: ["packages/*/src/**", "packages/*/*/src/**"],
      rules: {
        "@jolly-pixel/errors-in-errors-folder": "error"
      }
    },
    {
      files: ["**/icons.ts", "**/*Icons.ts"],
      rules: {
        "@stylistic/max-len": "off"
      }
    },
    ...voxelRenderer,
    ...assetServer,
    ...ui,
    ...physics,
    ...game,
    ...server,
    ...studio,
    ...desktop,
    ...ecs,
    ...e2e,
    ...cdp,
    {
      files: [
        "packages/editors/*/src/**",
        "packages/assets/*/src/**",
        "packages/ui/src/**"
      ],
      rules: {
        "@jolly-pixel/no-top-level-await": "error"
      }
    }
  ]
}));
