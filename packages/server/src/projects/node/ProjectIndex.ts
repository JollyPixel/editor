// Import Third-party Dependencies
import {
  ADMIN_ROLE,
  type Account
} from "@jolly-pixel/accounts";
import type {
  AccountMembership,
  ConfirmChange
} from "@jolly-pixel/accounts/node";
import { readAssetArchive } from "@jolly-pixel/asset-server";

// Import Internal Dependencies
import type {
  ArchivedProjectSummary,
  ProjectMembership,
  ProjectRemoval,
  ProjectSummary
} from "../api.ts";
import type { Download } from "../../http/node/Download.ts";
import type {
  HostedBackend,
  HostedProjects,
  ProjectStatus
} from "./HostedProjects.ts";
import { requireServerOwner } from "./requireServerOwner.ts";

// CONSTANTS
const kOwnerMembership = {
  status: "active",
  role: ADMIN_ROLE
} as const satisfies ProjectMembership;

export interface ProjectIndexOptions {
  projects: HostedProjects<HostedBackend>;
  memberships(accountId: string): AccountMembership[];
}

export class ProjectIndex {
  #projects: HostedProjects<HostedBackend>;
  #memberships: (accountId: string) => AccountMembership[];

  constructor(
    options: ProjectIndexOptions
  ) {
    this.#projects = options.projects;
    this.#memberships = options.memberships;
  }

  get removal(): ProjectRemoval {
    return this.#projects.removal;
  }

  async list(
    account: Account | null
  ): Promise<ProjectSummary[]> {
    const statuses = await this.#projects.statuses();
    const membershipOf = this.#membershipLookup(account);

    return statuses.flatMap((status) => {
      const membership = membershipOf(status);
      const { unavailable, access } = status;
      const discoverable = unavailable === null &&
        access !== null &&
        access.listed &&
        (access.join !== "invite" || access.guests);
      if (membership === null && !discoverable) {
        return [];
      }

      return [{
        slug: status.slug,
        unavailable: status.unavailable,
        membership,
        access: status.access
      }];
    });
  }

  async archives(
    account: Account | null
  ): Promise<ArchivedProjectSummary[]> {
    if (account?.owner !== true || this.removal === "unlist") {
      return [];
    }

    return (await this.#projects.archives.list()).map((archive) => {
      return {
        id: archive.id,
        slug: archive.slug,
        archivedAt: archive.archivedAt,
        expiresAt: archive.expiresAt
      };
    });
  }

  async create(
    account: Account,
    slug: string
  ): Promise<void> {
    requireServerOwner(account, "creates");
    await this.#projects.create(slug);
  }

  async import(
    account: Account,
    slug: string,
    bytes: Uint8Array
  ): Promise<void> {
    requireServerOwner(account, "imports");
    const archive = readAssetArchive(bytes);
    if (!archive.ok) {
      throw archive.val;
    }
    await this.#projects.import(slug, account, archive.val);
  }

  async rename(
    account: Account,
    slug: string,
    to: string
  ): Promise<void> {
    requireServerOwner(account, "renames");
    await this.#projects.rename(slug, to);
  }

  async remove(
    account: Account,
    slug: string,
    confirm: ConfirmChange
  ): Promise<void> {
    requireServerOwner(account, "deletes");
    if (this.removal === "archive") {
      confirm();
    }
    await this.#projects.remove(slug);
  }

  async archive(
    account: Account,
    slug: string
  ): Promise<void> {
    requireServerOwner(account, "archives");
    await this.#projects.archive(slug);
  }

  async restoreArchived(
    account: Account,
    id: string,
    slug: string
  ): Promise<void> {
    requireServerOwner(account, "restores");
    await this.#projects.archives.restore(id, slug);
  }

  async downloadArchived(
    account: Account,
    id: string
  ): Promise<Download> {
    requireServerOwner(account, "downloads archived");

    return this.#projects.archives.export(id);
  }

  async removeArchived(
    account: Account,
    id: string,
    confirm: ConfirmChange
  ): Promise<void> {
    requireServerOwner(account, "deletes");
    confirm();
    await this.#projects.archives.expire(id);
  }

  #membershipLookup(
    account: Account | null
  ): (status: ProjectStatus) => ProjectMembership | null {
    if (account === null) {
      return () => null;
    }
    if (account.owner) {
      return () => kOwnerMembership;
    }
    const memberships = new Map(
      this.#memberships(account.id).map(
        (membership) => [membership.realmId, projectMembership(membership)]
      )
    );

    return (status) => (
      status.id === null ? null : memberships.get(status.id) ?? null
    );
  }
}

function projectMembership(
  membership: AccountMembership
): ProjectMembership {
  return membership.pending ?
    {
      status: "pending"
    } :
    {
      status: "active",
      role: membership.role
    };
}
