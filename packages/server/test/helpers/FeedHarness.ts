// Import Third-party Dependencies
import {
  ADMIN_ROLE,
  type Member
} from "@jolly-pixel/accounts";

// Import Internal Dependencies
import {
  settingsEntry,
  type AuditEntry,
  type EditVersions
} from "#src/audit/node/AuditEntry.ts";
import {
  AuditFeed,
  type AuditFeedQuery
} from "#src/audit/node/AuditFeed.ts";
import { AuditLog } from "#src/audit/node/AuditLog.ts";
import {
  DEFAULT_ACCESS,
  ProjectAccess
} from "#src/project/node/ProjectAccess.ts";

// CONSTANTS
export const MINUTE = 60_000;
const kAccess = ProjectAccess.from({
  ...DEFAULT_ACCESS,
  defaultRole: "auditor",
  roles: {
    auditor: {
      "studio.$audit": "read"
    }
  }
}, "audit test");
export const ADMIN = member("alice", "Alice", ADMIN_ROLE);
export const AUDITOR = member("bob", "Bob", "auditor");

function member(
  id: string,
  username: string,
  role: string
): Member {
  return {
    id,
    username,
    role,
    owner: role === ADMIN_ROLE
  };
}

export class FeedHarness implements Disposable {
  static async open(): Promise<FeedHarness> {
    return new FeedHarness(await AuditLog.open(null));
  }

  readonly feed: AuditFeed;
  readonly accountLookups: string[] = [];
  #audit: AuditLog;

  constructor(
    audit: AuditLog
  ) {
    this.#audit = audit;
    this.feed = new AuditFeed({
      project: {
        access: kAccess
      },
      audit,
      account: (id) => {
        this.accountLookups.push(id);

        return [ADMIN, AUDITOR].find((account) => account.id === id) ?? null;
      },
      agentToken: (subject) => (subject === "agent:builder" ?
        {
          id: "builder",
          ownerId: "bob",
          name: "Builder",
          createdAt: 0
        } :
        null),
      assetPath: (assetId) => (assetId === "gone" ? undefined : `${assetId}.voxelmap.json`)
    });
  }

  record(
    ...entries: AuditEntry[]
  ): void {
    for (const entry of entries) {
      this.#audit.record(entry);
    }
  }

  edits(
    actorId: string,
    assetId: string,
    [from, to]: [from: number, to: number],
    versions: EditVersions = { from: null, to: null }
  ): void {
    this.record({
      type: "edits",
      actor: {
        type: "user",
        id: actorId
      },
      assetId,
      count: 1,
      from: from * MINUTE,
      to: to * MINUTE,
      versions,
      summary: null
    });
  }

  settings(
    actorId: string,
    minute: number
  ): void {
    this.record(settingsEntry({
      type: "user",
      id: actorId
    }, {
      section: "kinds",
      before: {},
      after: {}
    }, minute * MINUTE));
  }

  page(
    query: AuditFeedQuery,
    viewer = AUDITOR
  ): string[] {
    return this.feed.page(viewer, query).rows.map((row) => (row.type === "edits" ?
      `${row.actor.name} ${row.asset.id} ${row.from / MINUTE}-${row.to / MINUTE}` :
      `${row.actor.name} ${row.type}`));
  }

  [Symbol.dispose](): void {
    this.#audit.close();
  }
}
