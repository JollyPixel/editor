// Import Node.js Dependencies
import path from "node:path";

// Import Third-party Dependencies
import type {
  HtmlTagDescriptor,
  IndexHtmlTransformContext,
  Plugin
} from "vite";

// Import Internal Dependencies
import { physicsImport } from "../manifest/PhysicsImports.ts";
import { PLAY_PAGE_PATH } from "../play/playPage.ts";
import { BUILT_IN_PHYSICS_ENGINES } from "../settings/GameSettings.ts";
import {
  PLAYER_ROOT,
  posixPath
} from "./playerSources.ts";

// CONSTANTS
const kModulesDir = "src/player/modules";
const kServedFilePrefix = "/@fs";

export const PLAYER_MODULES: Readonly<Record<string, string>> = {
  three: "three.ts",
  "three/webgpu": "three.ts",
  "three/tsl": "three-tsl.ts",
  "@jolly-pixel/ecs": "ecs.ts",
  "@jolly-pixel/backend.three": "backend.three.ts",
  "@jolly-pixel/asset": "asset.ts",
  "@jolly-pixel/controls": "controls.ts",
  "@jolly-pixel/loop": "loop.ts",
  "@jolly-pixel/math": "math.ts",
  "@jolly-pixel/physics": "physics.ts",
  "@jolly-pixel/physics/ecs": "physics-ecs.ts",
  ...Object.fromEntries(BUILT_IN_PHYSICS_ENGINES.map(
    (engine) => [physicsImport(engine), `physics-${engine}.ts`]
  ))
};

export interface PlayerModulesOptions {
  /**
   * The folder holding the player's `src/player/modules/`.
   * @default this package
   */
  root?: string;
  /**
   * Path of the player's page from the build root.
   * @default "play/index.html"
   */
  page?: string;
}

export function playerModules(
  options: PlayerModulesOptions = {}
): Plugin {
  const {
    root = PLAYER_ROOT,
    page = PLAY_PAGE_PATH
  } = options;
  const files = new Set(Object.values(PLAYER_MODULES));
  const pageDir = path.posix.dirname(page);
  const pathnames = new Set([
    path.posix.join("/", page),
    path.posix.join("/", pageDir, "/")
  ]);
  let building = false;

  function modulePath(
    file: string
  ): string {
    return posixPath(root, kModulesDir, file);
  }

  function moduleUrl(
    file: string,
    context: IndexHtmlTransformContext
  ): string {
    const source = modulePath(file);
    if (context.bundle === undefined) {
      return path.posix.join(kServedFilePrefix, source);
    }

    const chunk = Object.values(context.bundle).find(
      (output) => output.type === "chunk" && output.facadeModuleId === source
    );
    if (chunk === undefined) {
      throw new Error(`The player build emitted no chunk for "${source}".`);
    }

    const url = path.posix.relative(pageDir, chunk.fileName);

    return url.startsWith(".") ? url : `./${url}`;
  }

  return {
    name: "game-player-modules",
    config(config, env) {
      building = env.command === "build";
      const serverRoot = path.resolve(config.root ?? "");

      return building ?
        {} :
        {
          optimizeDeps: {
            entries: Array.from(
              files,
              (file) => path.posix.relative(
                posixPath(serverRoot),
                modulePath(file)
              )
            )
          }
        };
    },
    buildStart() {
      if (!building) {
        return;
      }

      for (const file of files) {
        this.emitFile({
          type: "chunk",
          id: modulePath(file),
          name: `player-${path.parse(file).name}`,
          preserveSignature: "strict"
        });
      }
    },
    transformIndexHtml: {
      order: "post",
      handler(_html, context): HtmlTagDescriptor[] {
        if (!pathnames.has(context.path)) {
          return [];
        }

        const imports = Object.fromEntries(Object.entries(PLAYER_MODULES).map(
          ([specifier, file]) => [specifier, moduleUrl(file, context)]
        ));

        return [
          {
            tag: "script",
            attrs: {
              type: "importmap"
            },
            children: JSON.stringify({ imports }),
            injectTo: "head-prepend"
          }
        ];
      }
    }
  };
}
