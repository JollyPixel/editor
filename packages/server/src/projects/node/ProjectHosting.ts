// Import Node.js Dependencies
import path from "node:path";

// Import Third-party Dependencies
import { STATE_DIRECTORY } from "@jolly-pixel/asset-source";

// Import Internal Dependencies
import { folderGlob } from "../../project/node/PrivateFiles.ts";
import {
  PrefixMount,
  RootMount,
  type ProjectMount
} from "./ProjectMount.ts";
import { ProjectFolder } from "./ProjectFolder.ts";
import { ProjectList } from "./ProjectList.ts";
import type { ProjectRegistry } from "./ProjectRegistry.ts";
import { SingleProject } from "./SingleProject.ts";

// CONSTANTS
const kProjectListFile = "projects.json";

export interface ProjectHostingParts<
  TRegistry extends ProjectRegistry = ProjectRegistry
> {
  registry: TRegistry;
  mount: ProjectMount;
  /**
   * Folder of the server's own state, such as its accounts.
   */
  state: string;
  /**
   * Globs of the hosted files a dev server must not serve, besides each
   * project's own private files.
   * @default []
   */
  privateFiles?: Iterable<string>;
}

export class ProjectHosting<
  TRegistry extends ProjectRegistry = ProjectRegistry
> {
  static single(
    root: string
  ): ProjectHosting {
    const project = new SingleProject(root);

    return new ProjectHosting({
      registry: project,
      mount: new RootMount(project.slug),
      state: path.join(path.resolve(root), STATE_DIRECTORY)
    });
  }

  static folder(
    directory: string
  ): ProjectHosting {
    const resolved = path.resolve(directory);

    return new ProjectHosting({
      registry: new ProjectFolder(resolved),
      mount: new PrefixMount(),
      state: path.join(resolved, STATE_DIRECTORY),
      privateFiles: [`${folderGlob(resolved)}/**`]
    });
  }

  static list(
    state: string,
    folder: string
  ): ProjectHosting<ProjectList> {
    const resolved = path.resolve(state);

    return new ProjectHosting({
      registry: new ProjectList({
        file: path.join(resolved, kProjectListFile),
        folder
      }),
      mount: new PrefixMount(),
      state: resolved
    });
  }

  readonly registry: TRegistry;
  readonly mount: ProjectMount;
  readonly state: string;
  readonly privateFiles: readonly string[];

  constructor(
    parts: ProjectHostingParts<TRegistry>
  ) {
    this.registry = parts.registry;
    this.mount = parts.mount;
    this.state = parts.state;
    this.privateFiles = [...parts.privateFiles ?? []];
  }
}
