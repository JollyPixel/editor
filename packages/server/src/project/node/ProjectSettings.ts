// Import Node.js Dependencies
import { isDeepStrictEqual } from "node:util";

// Import Third-party Dependencies
import type {
  Account,
  Member
} from "@jolly-pixel/accounts";
import type {
  AccountsRealm,
  ConfirmChange
} from "@jolly-pixel/accounts/node";
import type { AssetBackend } from "@jolly-pixel/asset-server";
import type { KindPackage } from "@jolly-pixel/asset-server/node";
import type { Server } from "@jolly-pixel/network";

// Import Internal Dependencies
import {
  AccountsAccess,
  type AccountsPolicy
} from "../../accounts/node/AccountsAccess.ts";
import {
  settingsEntry,
  type SettingsChange
} from "../../audit/node/AuditEntry.ts";
import type { AuditLog } from "../../audit/node/AuditLog.ts";
import type { AuditRecorder } from "../../audit/node/AuditRecorder.ts";
import { kindPackageSections } from "./kindOptionSections.ts";
import { ProjectAccess } from "./ProjectAccess.ts";
import type {
  ProjectValueSection,
  Project
} from "./Project.ts";
import {
  settingsSectionSchema,
  type AccessChange,
  type KindPackageSettings,
  type PackageAddition,
  type ProjectSectionsReply,
  type ProjectSettingsReply,
  type SettingsSectionBody,
  type SettingsSectionName,
  type SettingsUpdate,
  type SettingsUpdateSections
} from "../api.ts";
import { KindFilter } from "../KindFilter.ts";
import type { KindOptions } from "../KindOptions.ts";
import type {
  ProjectRight,
  ProjectRights
} from "../ProjectRights.ts";
import type {
  AccessSection,
  KindFilterSection
} from "../ProjectSections.ts";
import type { ArchivedSections } from "./SettingsArchive.ts";
import type {
  MissingPackage,
  ShellPackages
} from "./ShellPackages.ts";
import { InvalidSettingsError } from "./errors/InvalidSettingsError.ts";
import { RoleInUseError } from "./errors/RoleInUseError.ts";
import { StaleSettingsError } from "./errors/StaleSettingsError.ts";

interface SettingsPlan {
  change: SettingsChange;
  apply?(): void;
}

interface SectionHandler<TName extends SettingsSectionName> {
  right: ProjectRight;
  plan(body: SettingsSectionBody<TName>): SettingsPlan | null;
}

type SectionHandlers = {
  [TName in SettingsSectionName]: SectionHandler<TName>;
};

type SettingsBackend = Pick<AssetBackend, "kinds" | "replaceSnapshotPolicy">;

type SettingsRetention = Pick<AuditRecorder, "replaceRetention">;

export interface ProjectSettingsOptions {
  project: Project;
  realm: AccountsRealm;
  /**
   * The policy the realm was opened with.
   * @default {}
   */
  accountsPolicy?: AccountsPolicy;
  server: Pick<Server, "replaceRights">;
  backend: SettingsBackend;
  audit: AuditLog;
  retention: SettingsRetention;
  /**
   * Packages of the served shell, which the project may add. Without it, the
   * project is offered none.
   */
  shellPackages?: ShellPackages;
  /**
   * Closes the project, which opens again with the packages of its file.
   */
  restart: () => Promise<void>;
}

export class ProjectSettings {
  #project: Project;
  #realm: AccountsRealm;
  #accountsPolicy: AccountsPolicy;
  #server: Pick<Server, "replaceRights">;
  #backend: SettingsBackend;
  #audit: AuditLog;
  #retention: SettingsRetention;
  #shellPackages: ShellPackages | undefined;
  #restart: () => Promise<void>;
  #writes: Promise<unknown> = Promise.resolve();
  #sections: SectionHandlers = {
    kinds: {
      right: "editSettings",
      plan: (kinds) => this.#planKinds(kinds)
    },
    access: {
      right: "manageAccess",
      plan: (change) => this.#planAccess(change)
    },
    kindFilter: {
      right: "editSettings",
      plan: (kindFilter) => this.#planKindFilter(KindFilter.from(kindFilter))
    },
    game: this.#valueSection("game"),
    physics: this.#valueSection("physics"),
    layers: this.#valueSection("layers"),
    loop: this.#valueSection("loop"),
    snapshot: this.#valueSection(
      "snapshot",
      (snapshot) => this.#backend.replaceSnapshotPolicy(snapshot)
    ),
    audit: this.#valueSection(
      "audit",
      (audit) => this.#retention.replaceRetention(audit)
    ),
    links: this.#valueSection("links")
  };

  constructor(
    options: ProjectSettingsOptions
  ) {
    this.#project = options.project;
    this.#realm = options.realm;
    this.#accountsPolicy = options.accountsPolicy ?? {};
    this.#server = options.server;
    this.#backend = options.backend;
    this.#audit = options.audit;
    this.#retention = options.retention;
    this.#shellPackages = options.shellPackages;
    this.#restart = options.restart;
  }

  get revision(): string {
    return this.#project.file.revision;
  }

  rights(
    role: string
  ): ProjectRights {
    return this.#project.access.projectRights(role);
  }

  read(
    account: Member
  ): ProjectSettingsReply {
    const rights = this.rights(account.role);
    rights.require("readSettings");

    const data: ProjectSettingsReply = {
      revision: this.revision,
      name: this.#project.name,
      editors: Array.from(this.#project.editors, (editor) => editor.package),
      kinds: this.#project.kinds.packages.map(
        (kindPackage) => this.#kindPackage(kindPackage)
      ),
      available: this.#missingPackages().map(({ name, kinds }) => {
        return {
          name,
          kinds
        };
      }),
      physicsPackages: this.#project.physicsPackages.list(),
      ...this.sections()
    };
    if (rights.allows("manageAccess")) {
      data.access = this.#project.access.toJSON();
    }

    return data;
  }

  sections(): ProjectSectionsReply {
    return {
      ...this.#project.sections(),
      runtimeOptions: this.#project.runtimeOptions
    };
  }

  async replace(
    account: Member,
    update: SettingsUpdate,
    confirm: ConfirmChange
  ): Promise<ProjectSettingsReply> {
    await this.#serialize(async() => {
      const rights = this.rights(account.role);
      const names = settingsSectionSchema.options.filter(
        (name) => update.sections[name] !== undefined
      );
      for (const name of names) {
        rights.require(this.#sections[name].right);
      }
      this.#requireCurrent(update.revision);

      const plans = this.#plans(update.sections);
      if (plans.some(({ change }) => change.section === "access")) {
        confirm();
      }
      await this.#write(account, plans);
    });

    return this.read(account);
  }

  async addPackage(
    account: Member,
    addition: PackageAddition
  ): Promise<void> {
    const { revision, name } = addition;
    await this.#serialize(async() => {
      this.rights(account.role).require("editSettings");
      this.#requireCurrent(revision);
      const missing = this.#missingPackages()
        .find((shellPackage) => shellPackage.name === name);
      if (missing === undefined) {
        throw new InvalidSettingsError(
          `"${name}" is not a package the project can add`
        );
      }

      const before = this.#project.packages;
      await this.#project.addPackages(missing.adds);
      this.#audit.record(settingsEntry({
        type: "user",
        id: account.id
      }, {
        section: "packages",
        before,
        after: this.#project.packages
      }));
      await this.#restart();
    });
  }

  async restore(
    account: Pick<Account, "id">,
    sections: ArchivedSections
  ): Promise<void> {
    const { kinds, access, kindFilter, ...values } = sections;
    const update: SettingsUpdateSections = {
      ...values,
      kinds: kinds && this.#kindOptionsWith(kinds),
      access: access && {
        access: {
          ...this.#project.access.toJSON(),
          ...access
        },
        renamedRoles: {}
      },
      kindFilter: kindFilter && this.#knownKindsOnly(kindFilter)
    };

    await this.#serialize(() => this.#write(account, this.#plans(update)));
  }

  #missingPackages(): MissingPackage[] {
    return this.#shellPackages?.missingFrom(this.#project.packages) ?? [];
  }

  #requireCurrent(
    revision: string
  ): void {
    if (revision !== this.revision) {
      throw new StaleSettingsError();
    }
  }

  #plans(
    sections: SettingsUpdateSections
  ): SettingsPlan[] {
    return settingsSectionSchema.options.flatMap(
      (name) => this.#plan(name, sections[name]) ?? []
    );
  }

  #plan<TName extends SettingsSectionName>(
    name: TName,
    body: SettingsSectionBody<TName> | undefined
  ): SettingsPlan | null {
    const handler: SectionHandler<TName> = this.#sections[name];

    return body === undefined ? null : handler.plan(body);
  }

  async #write(
    account: Pick<Account, "id">,
    plans: SettingsPlan[]
  ): Promise<void> {
    if (plans.length === 0) {
      return;
    }

    await this.#project.file.replace(Object.fromEntries(
      plans.map(({ change }) => [change.section, change.after])
    ));
    for (const plan of plans) {
      plan.apply?.();
    }
    for (const { change } of plans) {
      this.#audit.record(settingsEntry({
        type: "user",
        id: account.id
      }, change));
    }
  }

  #valueSection<TName extends ProjectValueSection>(
    section: TName,
    applied?: (value: SettingsSectionBody<TName>) => void
  ): SectionHandler<TName> {
    return {
      right: "editSettings",
      plan: (after) => {
        const before = this.#project.section(section);

        return isDeepStrictEqual(before, after) ?
          null :
          {
            change: {
              section,
              before,
              after
            },
            apply: () => applied?.(after)
          };
      }
    };
  }

  #planKindFilter(
    next: KindFilter
  ): SettingsPlan | null {
    const known = this.#knownKinds();
    const unknown = next.hidden.find((kind) => !known.has(kind));
    if (unknown !== undefined) {
      throw new InvalidSettingsError(
        `"${unknown}" is not an asset kind of the project`
      );
    }
    const previous = this.#project.kindFilter;
    if (next.equals(previous)) {
      return null;
    }

    return {
      change: {
        section: "kindFilter",
        before: previous.toJSON(),
        after: next.toJSON()
      }
    };
  }

  #planKinds(
    kinds: KindOptions
  ): SettingsPlan | null {
    const before = this.#project.kindOptions();
    const names = Object.keys(before);
    if (!isDeepStrictEqual(Object.keys(kinds).sort(), [...names].sort())) {
      throw new InvalidSettingsError(
        "kind packages are added and removed in the project file"
      );
    }

    const changed: KindPackage[] = [];
    for (const kindPackage of this.#project.kinds.packages) {
      const options = kinds[kindPackage.name];
      if (!isDeepStrictEqual(options, kindPackage.options)) {
        changed.push(withOptions(kindPackage, options));
      }
    }
    if (changed.length === 0) {
      return null;
    }

    return {
      change: {
        section: "kinds",
        before,
        after: Object.fromEntries(
          names.map((name) => [name, kinds[name]])
        )
      },
      apply: () => {
        for (const kindPackage of changed) {
          this.#project.kinds.replace(kindPackage);
          for (const handler of kindPackage.handlers) {
            this.#backend.kinds.replace(handler);
          }
        }
      }
    };
  }

  #planAccess(
    change: AccessChange
  ): SettingsPlan | null {
    const next = ProjectAccess.from(change.access, "access");
    const before = this.#project.access.toJSON();
    const after = next.toJSON();
    if (isDeepStrictEqual(before, after)) {
      return null;
    }
    const renamed = new Map(Object.entries(change.renamedRoles));
    assertRenames(before, after, renamed);
    this.#assertRemovable(before, after, renamed);
    const accountsAccess = AccountsAccess.resolve(
      next,
      this.#accountsPolicy
    );

    return {
      change: {
        section: "access",
        before,
        after
      },
      apply: () => {
        this.#server.replaceRights(
          next.rights,
          accountsAccess.roles.defaultRole
        );
        accountsAccess.applyTo(this.#realm, renamed);
        const moved = new Set(renamed.values());
        for (const role of Object.keys(after.roles)) {
          if (
            !moved.has(role) &&
            !isDeepStrictEqual(before.roles[role], after.roles[role])
          ) {
            this.#realm.revokeHolders(role);
          }
        }
      }
    };
  }

  #assertRemovable(
    before: AccessSection,
    after: AccessSection,
    renamed: ReadonlyMap<string, string>
  ): void {
    for (const role of Object.keys(before.roles)) {
      if (Object.hasOwn(after.roles, role)) {
        continue;
      }
      if (!renamed.has(role) && this.#realm.holders(role).length > 0) {
        throw new RoleInUseError(role, "an account holds it");
      }
      if (this.#accountsPolicy.defaultRole === role) {
        throw new RoleInUseError(role, "new accounts get it");
      }
    }
  }

  #kindOptionsWith(
    archived: KindOptions
  ): KindOptions {
    return Object.fromEntries(
      Object.entries(this.#project.kindOptions()).map(([name, options]) => [
        name,
        Object.hasOwn(archived, name) ? archived[name] : options
      ])
    );
  }

  #knownKindsOnly(
    kindFilter: KindFilterSection
  ): KindFilterSection {
    const known = this.#knownKinds();

    return {
      hidden: kindFilter.hidden.filter((kind) => known.has(kind))
    };
  }

  #knownKinds(): Set<string> {
    return new Set(
      this.#project.kinds.descriptors().map((descriptor) => descriptor.kind)
    );
  }

  #serialize(
    task: () => Promise<void>
  ): Promise<void> {
    const run = this.#writes.then(task);
    this.#writes = run.catch(() => undefined);

    return run;
  }

  #kindPackage(
    kindPackage: KindPackage
  ): KindPackageSettings {
    return {
      name: kindPackage.name,
      options: structuredClone(kindPackage.options),
      sections: kindPackageSections(kindPackage)
        .map((section) => structuredClone(section))
    };
  }
}

function assertRenames(
  before: AccessSection,
  after: AccessSection,
  renamed: ReadonlyMap<string, string>
): void {
  if (new Set(renamed.values()).size !== renamed.size) {
    throw new InvalidSettingsError("two roles cannot take the same name");
  }
  for (const [from, to] of renamed) {
    const valid = Object.hasOwn(before.roles, from) &&
      !Object.hasOwn(after.roles, from) &&
      Object.hasOwn(after.roles, to) &&
      !Object.hasOwn(before.roles, to);
    if (!valid) {
      throw new InvalidSettingsError(
        `the "${from}" role cannot be renamed to "${to}"`
      );
    }
  }
}

function withOptions(
  kindPackage: KindPackage,
  options: Readonly<Record<string, unknown>>
): KindPackage {
  try {
    return kindPackage.withOptions(options);
  }
  catch (error) {
    if (error instanceof TypeError) {
      throw new InvalidSettingsError(error.message, { cause: error });
    }

    throw error;
  }
}
