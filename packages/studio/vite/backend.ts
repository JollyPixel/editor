// Import Third-party Dependencies
import type { Plugin } from "vite";
import type { RunMode } from "@jolly-pixel/e2e";
import {
  PLAY_PAGE_DIR,
  type GamePlayer
} from "@jolly-pixel/game";
import {
  ServerBackend,
  ShellPackages,
  type ProjectHosting,
  type ServerBackendOptions,
  type Project,
  type ServerSettings
} from "@jolly-pixel/server/node";

// Import Internal Dependencies
import type { StudioFiles } from "../node/StudioFiles.ts";
import { E2E_BACKEND_OPTIONS } from "./e2eBackend.ts";
import type { EditorPagesApi } from "./pages/editorPages.ts";

export interface BackendPluginOptions {
  files: StudioFiles;
  hosting: ProjectHosting;
  project: Project;
  mode: RunMode;
  settings: ServerSettings;
  /**
   * Serves the editor pages and renders the play page this back-end answers.
   */
  pages: EditorPagesApi;
  /**
   * The player a game export ships.
   */
  player: GamePlayer;
}

export function backend(
  options: BackendPluginOptions
): Plugin {
  const {
    files,
    hosting,
    project,
    mode,
    settings,
    player
  } = options;
  let opened: ServerBackend | null = null;
  const log = settings.openLog(files.root);

  return {
    name: "studio-backend",
    apply: "serve",
    async configureServer(server) {
      const pages = options.pages.served(server);
      opened = await ServerBackend.open(
        {
          hosting,
          openProject: async(root) => (
            root === project.file.root ?
              project :
              files.openProject(root)
          ),
          shellPackages: ShellPackages.compiledFrom(project),
          ...backendOptions(mode, settings),
          ...await files.backendFiles(),
          player,
          editorPages: pages,
          playPage: {
            html: pages.claim(PLAY_PAGE_DIR)
          },
          allowedHosts: server.config.server.allowedHosts,
          logger: log.logger
        }
      );
      server.middlewares.use(opened.middleware);

      if (server.httpServer !== null) {
        opened.attach(server.httpServer);
      }
    },
    closeBundle: {
      order: "post",
      sequential: true,
      async handler() {
        await opened?.[Symbol.asyncDispose]();
        opened = null;
        await log[Symbol.asyncDispose]();
      }
    }
  };
}

function backendOptions(
  mode: RunMode,
  settings: ServerSettings
): Omit<
  ServerBackendOptions,
  "hosting" | "openProject" | "player" | "playPage" | "preferences"
> {
  const { inMemory } = mode.assetServer;
  if (mode.e2e) {
    const { accountsPolicy, ...e2eOptions } = E2E_BACKEND_OPTIONS;

    return {
      inMemory,
      ...e2eOptions,
      ...settings.hostsFolder ? {} : { accountsPolicy }
    };
  }

  return {
    inMemory,
    accounts: {
      masterPassword: settings.masterPassword
    }
  };
}
