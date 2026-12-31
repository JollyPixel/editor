// Import Node.js Dependencies
import { randomUUID } from "node:crypto";

// Import Third-party Dependencies
import { Emitter } from "@openally/emitt";
import { Mutex } from "@openally/mutex";
import {
  hashPassword,
  verifyPassword,
  type PasswordHash
} from "@jolly-pixel/network/node";

// Import Internal Dependencies
import {
  ADMIN_ROLE,
  type Account
} from "./account/Account.ts";
import { AccountEntity } from "./account/AccountEntity.ts";
import type { Username } from "./account/Username.ts";
import { AccountChangeRefusedError } from "./account/errors/AccountChangeRefusedError.ts";
import { UsernameTakenError } from "./account/errors/UsernameTakenError.ts";
import {
  AccountsThrottle,
  type AccountsThrottleOptions
} from "./auth/AccountsThrottle.ts";
import type { ConfirmChange } from "./auth/ConfirmChange.ts";
import { InvalidCredentialsError } from "./auth/errors/InvalidCredentialsError.ts";
import { accountSubjects } from "./auth/IssuedCredentials.ts";
import { AvatarImage } from "./avatar/AvatarImage.ts";
import { avatarPath } from "./http/routes.ts";
import { MasterPassword } from "./registration/MasterPassword.ts";
import { ServerClaimedError } from "./registration/errors/ServerClaimedError.ts";
import { Membership } from "./realm/Membership.ts";
import type { PasswordDigest } from "./session/PasswordDigest.ts";
import type { AccountsDatabase } from "./store/AccountsDatabase.ts";

// CONSTANTS
const kDefaultMaxConcurrentHashes = 2;

export interface Credentials {
  username: Username;
  password: PasswordDigest;
}

export interface AccountDirectoryOptions {
  database: AccountsDatabase;
  throttle?: AccountsThrottleOptions;
  maxConcurrentHashes?: number;
  masterPassword?: string;
  /**
   * Realms open in this process, which the former owner keeps as an admin
   * after a transfer even when they hold no membership yet.
   */
  openRealmIds?: () => Iterable<string>;
}

export type AccountDirectoryEventMap = {
  changed: () => void;
  revoked: (subject: string) => void;
  profile: (account: Account) => void;
};

export class AccountDirectory extends Emitter<AccountDirectoryEventMap> {
  readonly database: AccountsDatabase;

  #throttle: AccountsThrottle;
  #hashes: Mutex;
  #masterPassword: MasterPassword | null;
  #openRealmIds: () => Iterable<string>;
  #dummyHash: Promise<PasswordHash> | null = null;

  constructor(
    options: AccountDirectoryOptions
  ) {
    super();

    this.database = options.database;
    this.#throttle = new AccountsThrottle(options.throttle);
    this.#hashes = new Mutex({
      concurrency: options.maxConcurrentHashes ?? kDefaultMaxConcurrentHashes
    });
    this.#masterPassword = options.masterPassword === undefined ?
      null :
      new MasterPassword(options.masterPassword);
    this.#openRealmIds = options.openRealmIds ?? (() => []);
  }

  get claimed(): boolean {
    return this.database.accounts.size > 0;
  }

  async admitRegistration(
    masterPassword: string | undefined,
    address: string
  ): Promise<void> {
    await this.#throttle.reserveRegistration(address);
    if (!this.claimed) {
      this.#masterPassword?.assertGiven(masterPassword);
    }
  }

  hash(
    password: PasswordDigest
  ): Promise<PasswordHash> {
    return this.#hashing(
      () => hashPassword(password.value)
    );
  }

  insert(
    username: Username,
    hash: PasswordHash | null
  ): AccountEntity {
    if (this.database.accounts.named(username) !== null) {
      throw new UsernameTakenError(username.value);
    }
    const account = this.claimed ?
      AccountEntity.register(username) :
      AccountEntity.claim(username);
    this.database.accounts.insert(account, username, hash);

    return account;
  }

  async createOwner(
    credentials: Credentials
  ): Promise<AccountEntity> {
    this.#assertUnclaimed();
    const hash = await this.hash(credentials.password);
    const owner = this.database.transaction(() => {
      this.#assertUnclaimed();

      return this.insert(credentials.username, hash);
    });
    this.emit("changed");

    return owner;
  }

  provision(
    username: Username
  ): AccountEntity {
    if (!this.claimed) {
      throw new AccountChangeRefusedError(
        "the server has no owner: its first account registers with a password"
      );
    }
    const account = this.database.transaction(() => this.insert(username, null));
    this.emit("changed");

    return account;
  }

  named(
    username: Username
  ): Account | null {
    const account = this.database.accounts.named(username);

    return account === null ? null : this.toAccount(account);
  }

  async claim(
    credentials: Credentials,
    masterPassword: string | undefined,
    address: string
  ): Promise<AccountEntity> {
    await this.admitRegistration(masterPassword, address);

    return this.createOwner(credentials);
  }

  async login(
    credentials: Credentials,
    address: string
  ): Promise<AccountEntity> {
    const { username, password } = credentials;

    await this.#throttle.reserveLogin(username, address);
    const stored = this.database.accounts.credentials(username);
    const hash = stored?.hash ?? await this.#dummy();
    const valid = await this.#hashing(
      () => verifyPassword(password.value, hash)
    );
    if (stored === null || stored.hash === null || !valid) {
      throw new InvalidCredentialsError();
    }
    await this.#throttle.forgiveLogin(
      username,
      address
    );

    return stored.account;
  }

  account(
    id: string
  ): Account | null {
    const account = this.database.accounts.byId(id);

    return account === null ? null : this.toAccount(account);
  }

  transferOwnership(
    actorId: string,
    username: Username,
    confirm: ConfirmChange
  ): AccountEntity {
    const owner = this.database.transaction(() => {
      const actor = this.#actor(actorId);
      actor.assertOwner("transfers ownership");
      const target = this.#existingAccount(username);
      confirm();
      const realms = new Set([
        ...this.database.memberships.realmIds(),
        ...this.#openRealmIds()
      ]);
      for (const realmId of realms) {
        this.database.realm(realmId).members.save(
          Membership.active(realmId, actor.id, ADMIN_ROLE)
        );
      }
      this.database.accounts.assignOwner(target.id);

      return target.withOwnership(true);
    });
    this.emit("changed");
    for (const subject of accountSubjects(owner.id, this.database.issuedBy(owner.id))) {
      this.revoke(subject);
    }

    return owner;
  }

  deleteAccount(
    actorId: string,
    username: Username,
    confirm: ConfirmChange
  ): AccountEntity {
    const { account, subjects } = this.database.transaction(() => {
      this.#actor(actorId).assertOwner("deletes accounts");
      const target = this.#existingAccount(username);
      confirm();
      const subjects = accountSubjects(
        target.id,
        this.database.issuedBy(target.id)
      );
      this.database.accounts.delete(target.id);

      return {
        account: target,
        subjects
      };
    });
    this.emit("changed");
    for (const subject of subjects) {
      this.revoke(subject);
    }

    return account;
  }

  async replaceAvatar(
    accountId: string,
    image: Uint8Array
  ): Promise<Account> {
    const avatar = await AvatarImage.encode(image);
    const account = this.database.transaction(() => {
      const changed = this.#actor(accountId).withAvatar(avatar.hash);
      this.database.avatars.replace(accountId, avatar);

      return changed;
    });
    const replaced = this.toAccount(account);
    this.emit("changed");
    this.emit("profile", replaced);

    return replaced;
  }

  revoke(
    subject: string
  ): void {
    this.emit("revoked", subject);
  }

  toAccount(
    account: AccountEntity
  ): Account {
    return {
      id: account.id,
      username: account.username,
      owner: account.owner,
      avatar: account.avatarHash === null ?
        undefined :
        avatarPath(account.id, account.avatarHash)
    };
  }

  #actor(
    id: string
  ): AccountEntity {
    const account = this.database.accounts.byId(id);
    if (account === null) {
      throw new AccountChangeRefusedError(`no account has the id "${id}"`);
    }

    return account;
  }

  #existingAccount(
    username: Username
  ): AccountEntity {
    const account = this.database.accounts.named(username);
    if (account === null) {
      throw new AccountChangeRefusedError(
        `no account is named "${username.value}"`
      );
    }
    account.assertNotOwner();

    return account;
  }

  #assertUnclaimed(): void {
    if (this.claimed) {
      throw new ServerClaimedError();
    }
  }

  #dummy(): Promise<PasswordHash> {
    this.#dummyHash ??= this.#hashing(
      () => hashPassword(randomUUID())
    );

    return this.#dummyHash;
  }

  async #hashing<TResult>(
    task: () => Promise<TResult>
  ): Promise<TResult> {
    using _ = await this.#hashes.acquire();

    return await task();
  }
}
