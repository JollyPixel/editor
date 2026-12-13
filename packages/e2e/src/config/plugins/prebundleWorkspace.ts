// Import Node.js Dependencies
import path from "node:path";

// Import Third-party Dependencies
import type { Plugin } from "vite";

// Import Internal Dependencies
import {
  WorkspaceImportScan,
  containerModuleSource
} from "./WorkspaceImportScan.ts";

// CONSTANTS
const kWorkspaceScope = "@jolly-pixel/";
const kPage = "index.html";
const kPageExtension = ".html";
const kGlobPattern = /[*?[\]{}!]/;

export function prebundleWorkspace(): Plugin {
  let pages: string[] = [];

  return {
    name: "jolly-pixel:prebundle-workspace",
    apply: "serve",
    config() {
      return {
        optimizeDeps: {
          force: true
        }
      };
    },
    configResolved(config) {
      const { entries } = config.optimizeDeps;
      if (entries === undefined) {
        pages = [kPage];

        return;
      }

      pages = [entries].flat().filter((entry) => {
        if (kGlobPattern.test(entry)) {
          throw new TypeError(
            `optimizeDeps.entries "${entry}" is a glob: list each page path.`
          );
        }

        return entry.endsWith(kPageExtension);
      });
    },
    async configureServer(server) {
      const environment = server.environments.client;
      const scan = new WorkspaceImportScan({
        modules: containerModuleSource(
          environment.pluginContainer
        ),
        scope: kWorkspaceScope
      });
      const { optimizeDeps } = environment.config;
      for (const page of pages) {
        await scan.scanPage(
          path.posix.join(server.config.root, page)
        );
      }

      optimizeDeps.include = [
        ...optimizeDeps.include ?? [],
        ...scan.entries
      ];
    }
  };
}
