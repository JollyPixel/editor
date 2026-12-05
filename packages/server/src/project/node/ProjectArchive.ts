// Import Third-party Dependencies
import type {
  Account,
  Member
} from "@jolly-pixel/accounts";
import {
  exportAssetArchive,
  importAssetArchive,
  type ArchiveBackend,
  type AssetArchive,
  type ImportReport
} from "@jolly-pixel/asset-server";

// Import Internal Dependencies
import type { Project } from "./Project.ts";
import type { ProjectSettings } from "./ProjectSettings.ts";
import { readArchivedSettings } from "./SettingsArchive.ts";

// CONSTANTS
const kArchiveExtension = ".zip";

type ArchivedProjectSettings = Pick<ProjectSettings, "archived" | "restore">;

export interface ProjectArchiveOptions {
  project: Pick<Project, "access" | "name">;
  backend: ArchiveBackend;
  settings: ArchivedProjectSettings;
}

export class ProjectArchive {
  readonly fileName: string;

  #project: Pick<Project, "access">;
  #backend: ArchiveBackend;
  #settings: ArchivedProjectSettings;

  constructor(
    options: ProjectArchiveOptions
  ) {
    this.#project = options.project;
    this.#backend = options.backend;
    this.#settings = options.settings;
    this.fileName = `${options.project.name}${kArchiveExtension}`;
  }

  async export(
    account: Member
  ): Promise<Uint8Array> {
    this.#project.access.projectRights(account.role).require("export");

    const archive = await exportAssetArchive(this.#backend, {
      project: this.#settings.archived()
    });
    if (!archive.ok) {
      throw archive.val;
    }

    return archive.val;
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
