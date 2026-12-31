// Import Node.js Dependencies
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type { Member } from "@jolly-pixel/accounts";
import {
  Accounts,
  type AccountsRealm
} from "@jolly-pixel/accounts/node";
import { AssetServer } from "@jolly-pixel/asset-server/node";
import {
  VOXEL_MAP_KIND,
  VoxelMapState
} from "@jolly-pixel/asset.voxel-map";
import {
  DEFAULT_LOOP,
  DEFAULT_PHYSICS
} from "@jolly-pixel/game";

// Import Internal Dependencies
import type { SettingsEntry } from "#src/audit/node/AuditEntry.ts";
import { AuditLog } from "#src/audit/node/AuditLog.ts";
import type {
  ProjectSettingsReply,
  SettingsUpdateSections
} from "#src/project/api.ts";
import type { KindOptions } from "#src/project/KindOptions.ts";
import type { Project } from "#src/project/node/Project.ts";
import { ProjectSettings } from "#src/project/node/ProjectSettings.ts";
import type { ProjectSections } from "#src/project/ProjectSections.ts";
import { openTestProject } from "./testProject.ts";

// CONSTANTS
export const VOXEL_MAP_KINDS = "@jolly-pixel/asset.voxel-map";
export const CHANGED_SECTIONS: ProjectSections = {
  kindFilter: {
    hidden: ["voxelmap", "voxelmodel"]
  },
  game: {
    start: "scene-castle"
  },
  physics: {
    ...DEFAULT_PHYSICS,
    engine: "box3d"
  },
  layers: {
    render: ["World", "", "UI"],
    collision: ["Players"]
  },
  loop: {
    ...DEFAULT_LOOP,
    frameRate: "display"
  },
  snapshot: {
    delay: 500,
    maxDelay: 10_000
  },
  audit: {
    keepRowsDays: 365,
    keepVersionsDays: null
  },
  links: ["https://x.com/castle"]
};

export class SettingsHarness implements AsyncDisposable {
  static async open(): Promise<SettingsHarness> {
    const project = await openTestProject();
    const accounts = await Accounts.open({});
    const realm = accounts.realm("project", {
      roles: project.access.roles,
      join: "open"
    });
    const assetServer = await AssetServer.open({
      root: project.file.root,
      inMemory: true,
      handlers: project.kinds.handlers(),
      rights: project.access.rights,
      defaultRole: realm.roles.defaultRole,
      auth: realm
    });
    const harness = new SettingsHarness(
      project,
      accounts,
      realm,
      assetServer,
      await AuditLog.open(null)
    );
    harness.admin = await harness.register("Alice");

    return harness;
  }

  readonly project: Project;
  readonly realm: AccountsRealm;
  readonly settings: ProjectSettings;
  readonly revoked: string[] = [];
  readonly policies: unknown[] = [];
  admin!: Member;
  #accounts: Accounts;
  #assetServer: AssetServer;
  #audit: AuditLog;

  constructor(
    project: Project,
    accounts: Accounts,
    realm: AccountsRealm,
    assetServer: AssetServer,
    audit: AuditLog
  ) {
    this.project = project;
    this.realm = realm;
    this.#accounts = accounts;
    this.#assetServer = assetServer;
    this.#audit = audit;
    realm.watchRevocations((subject) => this.revoked.push(subject));
    this.settings = new ProjectSettings({
      project,
      realm,
      server: {
        replaceRights: (...rights) => assetServer.network.replaceRights(...rights)
      },
      backend: {
        kinds: assetServer.backend.kinds,
        replaceSnapshotPolicy: (policy) => {
          this.policies.push(policy);
        }
      },
      audit,
      retention: {
        replaceRetention: (policy) => {
          this.policies.push(policy);
        }
      },
      restart: async() => undefined
    });
  }

  get voxelMapChunkSize(): number {
    const state = this.#assetServer.backend.kinds.get(VOXEL_MAP_KIND).create("probe");
    assert.ok(state instanceof VoxelMapState);

    return state.world.chunkSize;
  }

  audited(): SettingsEntry[] {
    return this.#audit.page({ withoutAccounts: false }, 100)
      .toReversed()
      .map(({ entry }) => entry)
      .filter((entry) => entry.type === "settings");
  }

  kindsWith(
    voxelMapOptions: Record<string, unknown>
  ): KindOptions {
    return {
      ...this.project.kindOptions(),
      [VOXEL_MAP_KINDS]: voxelMapOptions
    };
  }

  update(
    sections: SettingsUpdateSections,
    revision = this.settings.revision
  ): Promise<ProjectSettingsReply> {
    return this.settings.replace(this.admin, {
      revision,
      sections
    }, () => undefined);
  }

  async register(
    username: string
  ): Promise<Member> {
    const registration = await this.realm.register({
      username,
      password: "p".repeat(43)
    }, {
      address: "203.0.113.7",
      secure: false,
      headers: {}
    });
    assert.ok(registration.status === "active");

    return registration.account;
  }

  async [Symbol.asyncDispose](): Promise<void> {
    await this.#assetServer.close();
    this.#audit.close();
    this.#accounts[Symbol.dispose]();
  }
}
