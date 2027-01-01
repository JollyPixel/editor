// Import Node.js Dependencies
import type { IncomingHttpHeaders } from "node:http";

// Import Internal Dependencies
import type { Account } from "./account/Account.ts";
import { AccountChangeRefusedError } from "./account/errors/AccountChangeRefusedError.ts";
import { Username } from "./account/Username.ts";
import { AccountDirectory } from "./AccountDirectory.ts";
import {
  AccountsRealm,
  type AccountsRealmOptions
} from "./AccountsRealm.ts";
import type { AccountsThrottleOptions } from "./auth/AccountsThrottle.ts";
import { parseCredentials } from "./auth/parseCredentials.ts";
import { PasswordConfirmations } from "./auth/PasswordConfirmations.ts";
import type { StoredAvatar } from "./avatar/AvatarImage.ts";
import type {
  ConfirmationBody,
  CredentialsBody,
  RegistrationBody
} from "./http/routes.schema.ts";
import { Guests } from "./guest/Guests.ts";
import { MemberDirectory } from "./realm/MemberDirectory.ts";
import { AccountsDatabase } from "./store/AccountsDatabase.ts";
import type { PreferenceOverrides } from "./account/PreferenceRepository.ts";
import { PasswordDigest } from "./session/PasswordDigest.ts";
import { SessionCookie } from "./session/SessionCookie.ts";
import { CookieSessions } from "./session/CookieSessions.ts";

// CONSTANTS
const kGuestCookieSuffix = "_guest";

export interface AccountsOptions {
  database: AccountsDatabase;
  /**
   * @default new SessionCookie()
   */
  cookie?: SessionCookie;
  throttle?: AccountsThrottleOptions;
  /**
   * Password hashes and checks running at once.
   * @default 2
   */
  maxConcurrentHashes?: number;
  /**
   * Secret the first registration must give. Without it, the first account
   * to register owns the server.
   */
  masterPassword?: string;
}

export interface AccountsOpenOptions extends Omit<AccountsOptions, "database"> {
  /**
   * @default ":memory:"
   */
  location?: string;
}

export interface Requester {
  /**
   * Client address the throttle counts attempts against.
   */
  address: string;
  /**
   * Whether the request came over TLS, which makes the cookie `Secure`.
   */
  secure: boolean;
  /**
   * Request headers the session cookie is read from.
   */
  headers: IncomingHttpHeaders;
}

export interface SignIn {
  account: Account;
  /**
   * `Set-Cookie` header value of the new session.
   */
  cookie: string;
}

export interface AccountMembership {
  realmId: string;
  role: string;
  pending: boolean;
}

export class Accounts implements Disposable {
  static async open(
    options: AccountsOpenOptions
  ): Promise<Accounts> {
    const {
      location,
      ...accountsOptions
    } = options;

    return new Accounts({
      ...accountsOptions,
      database: await AccountsDatabase.open(location)
    });
  }

  readonly cookie: SessionCookie;

  #database: AccountsDatabase;
  #directory: AccountDirectory;
  #sessions: CookieSessions;
  #confirmations: PasswordConfirmations;
  #guestCookie: SessionCookie;
  #realms = new Map<string, AccountsRealm>();

  constructor(
    options: AccountsOptions
  ) {
    this.#database = options.database;
    this.#directory = new AccountDirectory({
      database: options.database,
      throttle: options.throttle,
      maxConcurrentHashes: options.maxConcurrentHashes,
      masterPassword: options.masterPassword,
      openRealmIds: () => this.#realms.keys()
    });
    this.#sessions = new CookieSessions(
      options.database.sessions,
      this.#directory,
      options.cookie ?? new SessionCookie()
    );
    this.cookie = this.#sessions.cookie;
    this.#guestCookie = new SessionCookie({
      name: this.cookie.name + kGuestCookieSuffix,
      ttlMs: this.cookie.ttlMs
    });
    this.#confirmations = new PasswordConfirmations(this.#directory);
  }

  get claimed(): boolean {
    return this.#directory.claimed;
  }

  realm(
    id: string,
    options: AccountsRealmOptions
  ): AccountsRealm {
    if (this.#realms.has(id)) {
      throw new Error(`the realm "${id}" is already open`);
    }
    const { guests, ...memberOptions } = options;
    const realm = new AccountsRealm({
      members: new MemberDirectory({
        ...memberOptions,
        realmId: id,
        accounts: this.#directory
      }),
      sessions: this.#sessions,
      confirmations: this.#confirmations,
      guests: new Guests({
        accounts: this.#directory,
        cookie: this.#guestCookie,
        open: guests
      }),
      database: this.#database,
      closed: () => this.#realms.delete(id)
    });
    this.#realms.set(id, realm);

    return realm;
  }

  account(
    accountId: string
  ): Account | null {
    return this.#directory.account(accountId);
  }

  memberships(
    accountId: string
  ): AccountMembership[] {
    return this.#database.memberships
      .ofAccount(accountId)
      .map((membership) => {
        return {
          realmId: membership.realmId,
          role: membership.role,
          pending: membership.pending
        };
      });
  }

  forgetRealm(
    id: string
  ): void {
    if (this.#realms.has(id)) {
      throw new Error(`the realm "${id}" is open`);
    }
    this.#database.forgetRealm(id);
  }

  owner(): Account | null {
    const owner = this.#database.accounts.owner();

    return owner === null ? null : this.#directory.toAccount(owner);
  }

  async createOwner(
    body: CredentialsBody
  ): Promise<Account> {
    const owner = await this.#directory.createOwner(parseCredentials(body));

    return this.#directory.toAccount(owner);
  }

  async claim(
    body: RegistrationBody,
    requester: Requester
  ): Promise<SignIn> {
    const owner = await this.#directory.claim(
      parseCredentials(body),
      body.masterPassword,
      requester.address
    );

    return {
      account: this.#directory.toAccount(owner),
      cookie: this.#sessions.open(owner.id, requester.secure)
    };
  }

  openSession(
    accountId: string,
    secure: boolean
  ): SignIn {
    const account = this.#directory.account(accountId);
    if (account === null) {
      throw new AccountChangeRefusedError(
        `no account has the id "${accountId}"`
      );
    }

    return {
      account,
      cookie: this.#sessions.open(accountId, secure)
    };
  }

  named(
    username: string
  ): Account | null {
    return this.#directory.named(Username.parse(username));
  }

  async provision(
    username: string
  ): Promise<Account> {
    const account = this.#directory.provision(Username.parse(username));

    return this.#directory.toAccount(account);
  }

  hasPassword(
    accountId: string
  ): boolean {
    return this.#database.accounts.hasPassword(accountId);
  }

  async login(
    body: CredentialsBody,
    requester: Requester
  ): Promise<SignIn> {
    const account = await this.#directory.login(
      parseCredentials(body),
      requester.address
    );

    return {
      account: this.#directory.toAccount(account),
      cookie: this.#sessions.open(account.id, requester.secure)
    };
  }

  confirmPassword(
    accountId: string,
    body: ConfirmationBody,
    requester: Requester
  ): Promise<string> {
    return this.#confirmations.issue(
      accountId,
      PasswordDigest.parse(body.password),
      requester.address
    );
  }

  redeemConfirmation(
    accountId: string,
    confirmation?: string
  ): void {
    this.#confirmations.redeem(accountId, confirmation);
  }

  signOut(
    requester: Requester
  ): string {
    return this.#sessions.close(requester.headers, requester.secure);
  }

  signedIn(
    headers: IncomingHttpHeaders
  ): Account | null {
    const accountId = this.#sessions.accountId(headers);

    return accountId === null ? null : this.#directory.account(accountId);
  }

  replaceAvatar(
    accountId: string,
    image: Uint8Array
  ): Promise<Account> {
    return this.#directory.replaceAvatar(accountId, image);
  }

  avatar(
    accountId: string
  ): StoredAvatar | null {
    return this.#database.avatars.find(accountId);
  }

  agentAvatar(
    tokenId: string
  ): StoredAvatar | null {
    return this.#database.agentAvatars.find(tokenId);
  }

  preferences(
    accountId: string
  ): Map<string, PreferenceOverrides> {
    return this.#database.preferences.findAll(accountId);
  }

  replacePreferences(
    accountId: string,
    scope: string,
    overrides: PreferenceOverrides
  ): void {
    this.#database.preferences.replace(accountId, scope, overrides);
  }

  [Symbol.dispose](): void {
    for (const realm of this.#realms.values()) {
      realm[Symbol.dispose]();
    }
    this.#database.close();
  }
}
