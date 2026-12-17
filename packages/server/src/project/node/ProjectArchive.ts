// Import Third-party Dependencies
import type {
  Account,
  Member
} from "@jolly-pixel/accounts";
import {
  importAssetArchive,
  type ArchiveBackend,
  type AssetArchive,
  type ImportReport
} from "@jolly-pixel/asset-server";

// Import Internal Dependencies
import type { Download } from "../../http/node/Download.ts";
import { exportProject } from "./exportProject.ts";
import type { Project } from "./Project.ts";
import type { ProjectSettings } from "./ProjectSettings.ts";
import { readArchivedSettings } from "./SettingsArchive.ts";

type RestoredSettings = Pick<ProjectSettings, "restore">;

export interface ProjectArchiveOptions {
  project: Project;
  backend: ArchiveBackend;
  settings: RestoredSettings;
}

export class ProjectArchive {
  #project: Project;
  #backend: ArchiveBackend;
  #settings: RestoredSettings;

  constructor(
    options: ProjectArchiveOptions
  ) {
    this.#project = options.project;
    this.#backend = options.backend;
    this.#settings = options.settings;
  }

  async export(
    account: Member
  ): Promise<Download> {
    this.#project.access.projectRights(account.role).require("export");

    return exportProject(this.#project, this.#backend);
  }

  async restore(
    account: Account,
    archive: AssetArchive
  ): Promise<ImportReport> {
    await this.#settings.restore(account, readArchivedSettings(archive.project));
    const report = await importAssetArchive(this.#backend, archive, {
      onConflict: "replace",
      actor: {
        type: "user",
        id: account.id
      }
    });
    if (!report.ok) {
      throw report.val;
    }

    return report.val;
  }
}
