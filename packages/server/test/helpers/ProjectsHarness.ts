// Import Third-party Dependencies
import { PROJECT_FILE_PATH } from "@jolly-pixel/asset-server";

// Import Internal Dependencies
import { Project } from "#src/project/node/Project.ts";
import { HostedProjects } from "#src/projects/node/HostedProjects.ts";
import { ProjectFolder } from "#src/projects/node/ProjectFolder.ts";
import {
  recordingLogger,
  type RecordingLogger
} from "./recordingLogger.ts";
import { TempFolder } from "./tempFolder.ts";

export interface ProjectsHarnessHooks {
  open?(root: string): Promise<Project>;
  forget?(): Promise<void>;
}

export class ProjectsHarness implements AsyncDisposable {
  static async open(
    ids: Record<string, string | undefined>,
    hooks: ProjectsHarnessHooks = {}
  ): Promise<ProjectsHarness> {
    const folder = await TempFolder.create();
    for (const [slug, id] of Object.entries(ids)) {
      await folder.writeProject(slug, { id });
    }

    return new ProjectsHarness(folder, hooks);
  }

  readonly folder: TempFolder;
  readonly projects: HostedProjects<never>;
  readonly opened: string[] = [];
  readonly forgotten: string[] = [];
  readonly log: RecordingLogger = recordingLogger();

  constructor(
    folder: TempFolder,
    hooks: ProjectsHarnessHooks
  ) {
    const { open = (root) => Project.open(root), forget } = hooks;
    this.folder = folder;
    this.projects = new HostedProjects<never>({
      registry: new ProjectFolder(folder.path),
      openProject: (root) => {
        this.opened.push(root);

        return open(root);
      },
      start: () => Promise.reject(new Error("no project starts")),
      forget: async(projectId) => {
        await forget?.();
        this.forgotten.push(projectId);
      },
      logger: this.log.logger
    });
  }

  projectFile(
    slug: string
  ): string {
    return this.folder.join(slug, PROJECT_FILE_PATH);
  }

  async [Symbol.asyncDispose](): Promise<void> {
    await this.projects[Symbol.asyncDispose]();
    await this.folder[Symbol.asyncDispose]();
  }
}
