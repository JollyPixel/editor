// Import Third-party Dependencies
import {
  ARCHIVE_RETENTION_DAYS,
  type ArchivedProjectSummary
} from "@jolly-pixel/server";
import type { ConfirmOptions } from "@jolly-pixel/ui";
import { showConfirm } from "@jolly-pixel/ui/elements/dialog";

// Import Internal Dependencies
import type { ProjectsClient } from "../ProjectsClient.ts";
import { slugProblem } from "../projectSlug.ts";
import type { ProjectNameRequest } from "./ProjectNameDialog.ts";

export interface ProjectActionsHost {
  taken(): string[];
  askName(request: ProjectNameRequest): Promise<void>;
  attempt(action: () => Promise<void>): Promise<void>;
  reload(): Promise<void>;
}

export class ProjectActions {
  #client: ProjectsClient;
  #host: ProjectActionsHost;

  constructor(
    client: ProjectsClient,
    host: ProjectActionsHost
  ) {
    this.#client = client;
    this.#host = host;
  }

  rename(
    slug: string
  ): Promise<void> {
    return this.#host.askName({
      heading: `Rename "${slug}"`,
      icon: "pencil",
      confirmLabel: "Rename",
      pendingLabel: "Renaming…",
      slug,
      taken: this.#host.taken().filter((other) => other !== slug),
      submit: async(to) => {
        await this.#client.rename(slug, to);
        void this.#host.attempt(() => this.#host.reload());
      }
    });
  }

  archive(
    slug: string
  ): Promise<void> {
    return this.#confirmChange({
      title: `Archive the project "${slug}"?`,
      message: "Anyone working in it is disconnected. It stays under " +
        "Archived until you restore or delete it.",
      confirmLabel: "Archive"
    }, () => this.#client.archive(slug));
  }

  remove(
    slug: string
  ): Promise<void> {
    return this.#confirmChange({
      title: `Delete the project "${slug}"?`,
      message: "Anyone working in it is disconnected. It stays under " +
        `Archived for ${ARCHIVE_RETENTION_DAYS} days, from where you can ` +
        "restore or download it, then it is gone for good.",
      confirmLabel: "Delete",
      danger: true
    }, () => this.#client.remove(slug));
  }

  unlist(
    slug: string
  ): Promise<void> {
    return this.#confirmChange({
      title: `Remove "${slug}" from the list?`,
      message: "Anyone working in it is disconnected. Its folder stays " +
        "where it is on disk.",
      confirmLabel: "Remove",
      danger: true
    }, () => this.#client.remove(slug));
  }

  restoreArchived(
    archive: ArchivedProjectSummary
  ): Promise<void> {
    const { id, slug } = archive;
    const taken = this.#host.taken();
    if (slugProblem(slug, taken) === null) {
      return this.#change(() => this.#client.restoreArchived(id, slug));
    }

    return this.#host.askName({
      heading: `Restore "${slug}" under another name`,
      icon: "archive",
      confirmLabel: "Restore",
      pendingLabel: "Restoring…",
      slug,
      taken,
      submit: async(to) => {
        await this.#client.restoreArchived(id, to);
        void this.#host.attempt(() => this.#host.reload());
      }
    });
  }

  downloadArchived(
    archive: ArchivedProjectSummary
  ): Promise<void> {
    return this.#host.attempt(async() => {
      const download = await this.#client.downloadArchived(archive.id);
      download.save();
    });
  }

  removeArchived(
    archive: ArchivedProjectSummary
  ): Promise<void> {
    return this.#confirmChange({
      title: `Delete the archived project "${archive.slug}"?`,
      message: `You can still restore or download it for ${ARCHIVE_RETENTION_DAYS} ` +
        "days, then it is gone for good.",
      confirmLabel: "Delete",
      danger: true
    }, () => this.#client.removeArchived(archive.id));
  }

  async #confirmChange(
    question: ConfirmOptions,
    change: () => Promise<void>
  ): Promise<void> {
    if (await showConfirm(question)) {
      await this.#change(change);
    }
  }

  #change(
    change: () => Promise<void>
  ): Promise<void> {
    return this.#host.attempt(async() => {
      await change();
      await this.#host.reload();
    });
  }
}
