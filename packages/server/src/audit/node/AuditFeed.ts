// Import Third-party Dependencies
import type {
  Member,
  AccountActivity
} from "@jolly-pixel/accounts";

// Import Internal Dependencies
import {
  AuditActors,
  type AuditActorLookups
} from "./AuditActors.ts";
import type {
  AuditRecord,
  EditVersions
} from "./AuditEntry.ts";
import { auditCsv } from "./AuditCsv.ts";
import type {
  AuditLog,
  AuditPosition,
  AuditSelection
} from "./AuditLog.ts";
import { HistoryPoints } from "./HistoryPoints.ts";
import type { Project } from "../../project/node/Project.ts";
import type { ProjectRights } from "../../project/ProjectRights.ts";
import type {
  AuditAccountActivity,
  AuditActor,
  AuditAsset,
  AuditFilter,
  AuditPage,
  AuditQuery,
  AuditRow,
  AuditVersions
} from "../api.ts";

// CONSTANTS
const kPageRows = 50;
const kExportBatch = 500;
const kCursorPattern = /^(\d+)\.(\d+)$/;

export interface AuditFeedOptions extends AuditActorLookups {
  project: Pick<Project, "access">;
  audit: AuditLog;
  assetPath: (assetId: string) => string | undefined;
}

export interface AuditFeedQuery extends AuditQuery {
  /**
   * @default 50
   */
  limit?: number;
}

export class AuditFeed {
  #project: Pick<Project, "access">;
  #audit: AuditLog;
  #actorLookups: AuditActorLookups;
  #assetPath: (assetId: string) => string | undefined;

  constructor(
    options: AuditFeedOptions
  ) {
    this.#project = options.project;
    this.#audit = options.audit;
    this.#actorLookups = {
      account: options.account,
      agentToken: options.agentToken
    };
    this.#assetPath = options.assetPath;
  }

  page(
    viewer: Member,
    query: AuditFeedQuery
  ): AuditPage {
    const { cursor, limit = kPageRows, ...filter } = query;
    const records = this.#audit.page(
      this.#selection(viewer, filter),
      limit + 1,
      decodeCursor(cursor)
    );
    const rows = records.slice(0, limit);
    const last = rows.at(-1);
    const actors = new AuditActors(this.#actorLookups);

    return {
      rows: rows.map((record) => this.#resolve(record, actors)),
      next: records.length > limit && last !== undefined ?
        encodeCursor(last) :
        null
    };
  }

  actors(
    viewer: Member
  ): AuditActor[] {
    const actors = new AuditActors(this.#actorLookups);

    return this.#audit.actors(this.#selection(viewer, {}))
      .map((actor) => actors.resolve(actor))
      .sort((left, right) => left.name.localeCompare(right.name));
  }

  export(
    viewer: Member,
    filter: AuditFilter
  ): IterableIterator<string> {
    return auditCsv(this.#rows(this.#selection(viewer, filter)));
  }

  * #rows(
    selection: AuditSelection
  ): IterableIterator<AuditRow> {
    const actors = new AuditActors(this.#actorLookups);
    let after: AuditPosition | undefined;
    do {
      const records = this.#audit.page(selection, kExportBatch, after);
      for (const record of records) {
        yield this.#resolve(record, actors);
      }
      after = records.length === kExportBatch ? records.at(-1) : undefined;
    }
    while (after !== undefined);
  }

  #rights(
    viewer: Member
  ): ProjectRights {
    const rights = this.#project.access.projectRights(viewer.role);
    rights.require("audit");

    return rights;
  }

  #selection(
    viewer: Member,
    filter: AuditFilter
  ): AuditSelection {
    return {
      ...filter,
      withoutAccounts: !this.#rights(viewer).allows("manageAccess")
    };
  }

  #resolve(
    record: AuditRecord,
    actors: AuditActors
  ): AuditRow {
    const { id, entry } = record;
    const actor = actors.resolve(entry.actor);
    switch (entry.type) {
      case "edits": {
        const { assetId, versions, ...run } = entry;

        return {
          id,
          ...run,
          actor,
          asset: this.#asset(assetId, null),
          versions: historyVersions(versions)
        };
      }
      case "asset": {
        const { assetId, path, ...change } = entry;

        return {
          id,
          ...change,
          actor,
          asset: this.#asset(assetId, path)
        };
      }
      case "tag": {
        const { assetId, ...tag } = entry;

        return {
          id,
          ...tag,
          actor,
          asset: this.#asset(assetId, null)
        };
      }
      case "folder":
        return {
          id,
          ...entry,
          actor
        };
      case "account":
        return {
          id,
          ...entry,
          actor,
          activity: this.#activity(entry.activity)
        };
      case "settings": {
        const { change, ...settings } = entry;

        return {
          id,
          ...settings,
          ...change,
          actor
        };
      }
      default:
        return entry satisfies never;
    }
  }

  #asset(
    assetId: string,
    path: string | null
  ): AuditAsset {
    return {
      id: assetId,
      path: this.#assetPath(assetId) ?? path
    };
  }

  #activity(
    activity: AccountActivity
  ): AuditAccountActivity {
    switch (activity.type) {
      case "share-link-created":
      case "share-link-revoked":
        return {
          type: activity.type,
          asset: this.#asset(activity.assetId, null)
        };
      case "agent-token-created":
      case "agent-token-revoked":
        return {
          type: activity.type,
          name: activity.name
        };
      case "invitation-created":
      case "invitation-revoked":
        return {
          type: activity.type,
          role: activity.role
        };
      case "registered":
      case "joined":
        return {
          type: activity.type,
          username: activity.username,
          pending: activity.pending
        };
      case "approved":
      case "invited":
        return {
          type: activity.type,
          username: activity.username,
          role: activity.role
        };
      case "role-changed":
        return {
          type: activity.type,
          username: activity.username,
          from: activity.from,
          to: activity.to
        };
      default:
        return {
          type: activity.type,
          username: activity.username
        };
    }
  }
}

function historyVersions(
  versions: EditVersions
): AuditVersions | null {
  const { from, to } = versions;

  return from === null || to === null || from === to ?
    null :
    {
      from: HistoryPoints.tagName(from),
      to: HistoryPoints.tagName(to)
    };
}

function encodeCursor(
  position: AuditPosition
): string {
  return `${position.at}.${position.id}`;
}

function decodeCursor(
  cursor: string | undefined
): AuditPosition | undefined {
  const match = kCursorPattern.exec(cursor ?? "");

  return match === null ?
    undefined :
    {
      at: Number(match[1]),
      id: Number(match[2])
    };
}
