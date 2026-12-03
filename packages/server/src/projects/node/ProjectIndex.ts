// Import Third-party Dependencies
import {
  ADMIN_ROLE,
  type Account
} from "@jolly-pixel/accounts";
import type { AccountMembership } from "@jolly-pixel/accounts/node";
import { readAssetArchive } from "@jolly-pixel/asset-server";

// Import Internal Dependencies
import type {
  ProjectMembership,
  ProjectSummary
} from "../api.ts";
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

  async list(
    account: Account | null
  ): Promise<ProjectSummary[]> {
    const statuses = await this.#projects.statuses();
    const membershipOf = this.#membershipLookup(account);

    return statuses.flatMap((status) => {
      const membership = membershipOf(status);
      if (membership === null && !discoverable(status)) {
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
    slug: string
  ): Promise<void> {
    requireServerOwner(account, "deletes");
    await this.#projects.remove(slug);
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

function discoverable(
  status: ProjectStatus
): boolean {
  const { unavailable, access } = status;

  return unavailable === null &&
    access !== null &&
    access.listed &&
    access.join !== "invite";
}
