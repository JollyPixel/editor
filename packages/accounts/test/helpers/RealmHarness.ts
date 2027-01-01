// Import Node.js Dependencies
import assert from "node:assert/strict";
import type { IncomingHttpHeaders } from "node:http";
import { DatabaseSync } from "node:sqlite";

// Import Third-party Dependencies
import { SqliteDatabase } from "@jolly-pixel/sqlite";

// Import Internal Dependencies
import type { AccountActivity } from "#src/AccountActivity.ts";
import { AccountEntity } from "#src/account/AccountEntity.ts";
import { Username } from "#src/account/Username.ts";
import {
  AccountDirectory,
  type AccountDirectoryOptions
} from "#src/AccountDirectory.ts";
import { PasswordConfirmations } from "#src/auth/PasswordConfirmations.ts";
import { SecretToken } from "#src/auth/SecretToken.ts";
import { Guests } from "#src/guest/Guests.ts";
import type { RegistrationBody } from "#src/index.ts";
import {
  MemberDirectory,
  type MemberDirectoryOptions
} from "#src/realm/MemberDirectory.ts";
import { Membership } from "#src/realm/Membership.ts";
import { CookieSessions } from "#src/session/CookieSessions.ts";
import {
  AccountRoles,
  AccountsDatabase,
  AccountsRealm,
  SessionCookie,
  type Requester
} from "#src/node.ts";

// CONSTANTS
export const REALM = "project";
export const OTHER_REALM = "other-project";
export const ROLES = new AccountRoles({
  roles: ["member", "spectator"],
  defaultRole: "spectator"
});
export const REQUESTER: Requester = {
  address: "203.0.113.7",
  secure: false,
  headers: {}
};

export interface RealmHarnessOptions extends
  Partial<AccountDirectoryOptions>,
  Partial<Omit<MemberDirectoryOptions, "accounts">> {
  requests?: string[];
  guests?: boolean;
}

export function name(
  value: string
): Username {
  return Username.parse(value);
}

export function confirmed(): void {
  return undefined;
}

export function neverAsked(): void {
  assert.fail("asked to confirm a refused change");
}

export function credentials(
  username: string,
  options: Partial<RegistrationBody> = {}
): RegistrationBody {
  return {
    username,
    password: "p".repeat(43),
    ...options
  };
}

export function cookieHeaders(
  setCookie: string
): IncomingHttpHeaders {
  return {
    cookie: setCookie.split(";")[0]
  };
}

export function createDatabase(
  sqlite = new DatabaseSync(":memory:")
): AccountsDatabase {
  return new AccountsDatabase(new SqliteDatabase(sqlite));
}

export class RealmHarness implements Disposable {
  readonly database: AccountsDatabase;
  readonly accounts: AccountDirectory;
  readonly members: MemberDirectory;
  readonly realm: AccountsRealm;
  readonly ids: string[];
  readonly revoked: string[] = [];
  readonly activity: AccountActivity[] = [];
  changes = 0;

  #close: () => void;

  constructor(
    usernames: string[],
    options: RealmHarnessOptions = {}
  ) {
    const {
      database = createDatabase(),
      requests = [],
      realmId = REALM,
      roles = ROLES,
      join,
      guests,
      maxRequests,
      ...directoryOptions
    } = options;
    this.database = database;
    this.#close = options.database === undefined ? () => database.close() : () => undefined;
    for (const username of [...usernames, ...requests]) {
      const owner = database.accounts.size === 0;
      const account = owner ?
        AccountEntity.claim(name(username)) :
        AccountEntity.register(name(username));
      database.accounts.insert(account, name(username), null);
      if (!owner) {
        this.enroll(
          requests.includes(username) ?
            Membership.request(realmId, account.id, "spectator") :
            Membership.active(realmId, account.id, "spectator")
        );
      }
    }
    this.ids = Array.from(database.accounts, ({ id }) => id);

    this.accounts = new AccountDirectory({
      database,
      ...directoryOptions
    });
    this.members = new MemberDirectory({
      realmId,
      accounts: this.accounts,
      roles,
      join,
      maxRequests
    });
    this.realm = new AccountsRealm({
      members: this.members,
      sessions: new CookieSessions(database.sessions, this.accounts, new SessionCookie()),
      confirmations: new PasswordConfirmations(this.accounts),
      guests: new Guests({
        accounts: this.accounts,
        cookie: new SessionCookie({ name: "jolly_guest" }),
        open: guests
      }),
      database,
      closed: () => undefined
    });
    this.members.events.on("changed", () => {
      this.changes++;
    });
    this.realm.watchRevocations((subject) => this.revoked.push(subject));
    this.realm.watchActivity((activity) => this.activity.push(activity));
  }

  get roster(): string[] {
    return Array.from(this.members, ({ username, role }) => `${username}:${role}`);
  }

  get requests(): string[] {
    return Array.from(this.members.requests(), ({ username }) => username);
  }

  enroll(
    membership: Membership
  ): void {
    this.database.realm(membership.realmId).members.save(membership);
  }

  membership(
    realmId: string,
    accountId: string
  ): Membership | null {
    return this.database.realm(realmId).members.byId(accountId)?.membership ?? null;
  }

  issue(
    accountId: string,
    realmId = REALM
  ): { link: string; agent: string; } {
    const id = `${realmId}-${accountId}`;
    const realm = this.database.realm(realmId);
    realm.shareLinks.insert({
      id,
      token: SecretToken.mint().value,
      assetId: "asset-a",
      createdBy: accountId,
      createdAt: 0,
      expiresAt: null
    });
    realm.agentTokens.insert({
      id,
      ownerId: accountId,
      name: "Golem",
      createdAt: 0
    }, SecretToken.mint());

    return {
      link: `share:${id}`,
      agent: `agent:${id}`
    };
  }

  [Symbol.dispose](): void {
    this.realm[Symbol.dispose]();
    this.#close();
  }
}
