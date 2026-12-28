// Import Node.js Dependencies
import { existsSync } from "node:fs";
import path from "node:path";
import { loadEnvFile } from "node:process";

if (existsSync(".env")) {
  loadEnvFile();
}

// Import Third-party Dependencies
import {
  defineConfig,
  searchForWorkspaceRoot,
  type UserConfig
} from "vite";
import {
  createProjectFileWatchPlugin,
  createProjectKindsPlugin
} from "@jolly-pixel/asset-server/node";
import {
  PORTS,
  RunMode
} from "@jolly-pixel/e2e";
import { PLAY_PAGE_DIR } from "@jolly-pixel/game";
import {
  PLAYER_PAGE_SOURCE,
  PlayerBuild,
  offlinePlay,
  playerModules
} from "@jolly-pixel/game/node";
import {
  PREVIEW_PAGE_DIR,
  PROJECTS_PAGE_DIR
} from "@jolly-pixel/server";
import { ServerSettings } from "@jolly-pixel/server/node";

// Import Internal Dependencies
import {
  openWorkspaceProject,
  WORKSPACE_STUDIO
} from "./node/workspace.ts";
import { backend } from "./vite/backend.ts";
import { bootPreloads } from "./vite/bootPreloads.ts";
import { compileHints } from "./vite/compileHints.ts";
import { scriptDocs } from "./vite/docs/scriptDocs.ts";
import { EditorPageFiles } from "./vite/pages/EditorPageFiles.ts";
import { editorPages } from "./vite/pages/editorPages.ts";
import { projectContributions } from "./vite/project/contributions.ts";
import { devEnvironment } from "./vite/project/devProjects.ts";
import { projectManifest } from "./vite/project/manifest.ts";

// CONSTANTS
const kLazyKindDependencies = ["opentype.js"];
const kShellModules = [
  "./src/index.ts",
  "./src/connection/offline.ts"
];
const kCompileHintModules = [
  /\/packages\/ui\/dist\//,
  /\/three\/build\/three\.(?:webgpu|nodes)\.js$/,
  /\/packages\/editors\/[^/]+\/(?:src|dist)\//
];
const kViteDefaultDeny = [
  ".env",
  ".env.*",
  "*.{crt,pem,key,p12,pfx,cer,der}",
  ".npmrc",
  ".yarnrc.yml",
  "**/.git/**"
];

export default defineConfig(async(env): Promise<UserConfig> => {
  const mode = new RunMode(
    env,
    { port: PORTS.studio }
  );
  const settings = ServerSettings.parse(
    await devEnvironment(process.env, mode, WORKSPACE_STUDIO.root)
  );
  const hosting = settings.hosting(WORKSPACE_STUDIO.root);
  const project = await openWorkspaceProject(
    settings,
    {
      inMemory: mode.assetServer.inMemory || settings.hostsFolder
    }
  );
  const pages = editorPages(
    new EditorPageFiles(project.editors),
    {
      shellPages: {
        [PREVIEW_PAGE_DIR]: "pages/preview.html",
        [PROJECTS_PAGE_DIR]: "pages/projects.html",
        [PLAY_PAGE_DIR]: PLAYER_PAGE_SOURCE
      }
    }
  );
  const player = new PlayerBuild({
    plugins: [projectContributions(project)]
  });

  return {
    base: "./",
    optimizeDeps: {
      exclude: kLazyKindDependencies
    },
    server: {
      ...mode.server,
      warmup: {
        clientFiles: kShellModules
      },
      fs: {
        allow: [
          searchForWorkspaceRoot(import.meta.dirname),
          ...project.kinds.resolver.directories
        ],
        deny: [
          ...kViteDefaultDeny,
          ...project.privateFiles,
          ...hosting.privateFiles
        ]
      }
    },
    plugins: [
      mode.plugins(),
      createProjectKindsPlugin(project.kinds),
      projectContributions(project),
      projectManifest(project),
      bootPreloads({
        offlineModule: path.join(import.meta.dirname, "src/connection/offline.ts")
      }),
      scriptDocs(path.join(WORKSPACE_STUDIO.root, "..")),
      createProjectFileWatchPlugin(project.file),
      playerModules(),
      compileHints({
        modules: kCompileHintModules
      }),
      offlinePlay(player),
      mode.serve && backend({
        files: WORKSPACE_STUDIO,
        hosting,
        project,
        mode,
        settings,
        pages: pages.api,
        player
      }),
      pages
    ]
  };
});
