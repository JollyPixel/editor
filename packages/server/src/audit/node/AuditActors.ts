// Import Third-party Dependencies
import type * as EventStore from "@jolly-pixel/event-store";
import {
  agentTokenId,
  type Account,
  type AgentToken
} from "@jolly-pixel/accounts";

// Import Internal Dependencies
import { actorKey } from "./AuditEntry.ts";
import type { AuditActor } from "../api.ts";

// CONSTANTS
const kShareSubjectPrefix = "share:";
const kSystemNames: Readonly<Record<string, string>> = {
  "fs-watcher": "Files on disk",
  restore: "Restore",
  "dependency-backfill": "Dependency backfill"
};

export interface AuditActorLookups {
  account: (accountId: string) => Account | null;
  agentToken: (subject: string) => AgentToken | null;
}

export class AuditActors {
  #lookups: AuditActorLookups;
  #resolved = new Map<string, AuditActor>();

  constructor(
    lookups: AuditActorLookups
  ) {
    this.#lookups = lookups;
  }

  resolve(
    actor: EventStore.Actor
  ): AuditActor {
    const key = actorKey(actor);
    let resolved = this.#resolved.get(key);
    if (resolved === undefined) {
      resolved = this.#describe(key, actor);
      this.#resolved.set(key, resolved);
    }

    return resolved;
  }

  #describe(
    key: string,
    actor: EventStore.Actor
  ): AuditActor {
    if (actor.type === "system") {
      return {
        key,
        id: null,
        name: kSystemNames[actor.source] ?? actor.source,
        kind: "system"
      };
    }
    if (actor.id.startsWith(kShareSubjectPrefix)) {
      return {
        key,
        id: null,
        name: "Share link guest",
        kind: "share"
      };
    }
    if (agentTokenId(actor.id) !== null) {
      return this.#agent(key, actor.id);
    }

    const account = this.#lookups.account(actor.id);

    return account === null ?
      {
        key,
        id: actor.id,
        name: "Deleted user",
        kind: "deleted"
      } :
      {
        key,
        id: actor.id,
        name: account.username,
        kind: "user"
      };
  }

  #agent(
    key: string,
    subject: string
  ): AuditActor {
    const token = this.#lookups.agentToken(subject);
    if (token !== null) {
      const owner = this.#lookups.account(token.ownerId);
      if (owner !== null) {
        return {
          key,
          id: subject,
          name: `${token.name} (${owner.username})`,
          kind: "agent"
        };
      }
    }

    return {
      key,
      id: subject,
      name: "Deleted golem",
      kind: "deleted"
    };
  }
}
