// Import Node.js Dependencies
import fs from "node:fs/promises";
import path from "node:path";

// Import Third-party Dependencies
import type { AssetSeedMap } from "@jolly-pixel/asset-server";
import type {
  PackageResolverOptions,
  ProjectFileOpenOptions
} from "@jolly-pixel/asset-server/node";
import {
  Project,
  type ServerBackendOptions
} from "@jolly-pixel/server/node";

// Import Internal Dependencies
import { STUDIO_PROJECT_FILE } from "./projectTemplate.ts";
import { SHELL_PREFERENCES } from "../shared/preferences.ts";
import { createStudioSeed } from "../shared/seed.ts";

export type StudioBackendFiles = Pick<
  ServerBackendOptions,
  "seed" | "preferences"
>;

export class StudioFiles {
  readonly root: string;
  readonly shell: string;

  readonly #packages: PackageResolverOptions;
  readonly #blockset: string;

  constructor(
    root: string
  ) {
    this.root = path.resolve(root);
    this.shell = path.join(this.root, "dist");
    this.#packages = {
      fallbacks: [this.root],
      searchFolders: [
        path.join(this.root, "..", "assets"),
        path.join(this.root, "..", "editors")
      ]
    };
    this.#blockset = path.join(this.root, "public", "textures", "blockset.png");
  }

  openProject(
    projectRoot: string,
    options: ProjectFileOpenOptions = {}
  ): Promise<Project> {
    return Project.open(
      projectRoot,
      {
        ...options,
        packages: this.#packages,
        template: STUDIO_PROJECT_FILE
      }
    );
  }

  async seed(): Promise<AssetSeedMap> {
    return createStudioSeed(await fs.readFile(this.#blockset));
  }

  async backendFiles(): Promise<StudioBackendFiles> {
    return {
      seed: await this.seed(),
      preferences: SHELL_PREFERENCES
    };
  }
}
