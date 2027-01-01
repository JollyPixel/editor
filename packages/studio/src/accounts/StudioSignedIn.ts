// Import Third-party Dependencies
import {
  AccountsRequestError,
  AccountsRoster,
  type AccountsFailureCode,
  type Member,
  type AccountsClient
} from "@jolly-pixel/accounts";
import type { PeerMetadata } from "@jolly-pixel/network";
import type { Client } from "@jolly-pixel/network/client";
import type {
  PreferenceOverrides,
  Preferences
} from "@jolly-pixel/preferences";
import {
  peerIdentity,
  type PeerIdentity
} from "@jolly-pixel/ui";
import { toPeerProfileMetadata } from "@jolly-pixel/ui/network";
import type { GameExportAssets } from "@jolly-pixel/game";
import type {
  PackageAddition,
  ProjectRights
} from "@jolly-pixel/server";

// Import Internal Dependencies
import type { StudioClients } from "../api/StudioClients.ts";
import { AuditPages } from "../audit/AuditPages.ts";
import type { FileDownload } from "../browser/FileDownload.ts";
import { socketUrl } from "../connection/socketUrl.ts";
import { StudioAgentTokens } from "../golem/StudioAgentTokens.ts";
import { StudioInvitations } from "../invitations/StudioInvitations.ts";
import type { PlayTarget } from "../play/StudioPlay.ts";
import { AccountPreferences } from "../preferences/AccountPreferences.ts";
import type { PreferencesMirror } from "../preferences/PreferencesMirror.ts";
import {
  type SharedSections,
  StudioProjectSettings
} from "../project/StudioProjectSettings.ts";
import { StudioShareLinks } from "../shares/StudioShareLinks.ts";
import { SessionRenewal } from "./SessionRenewal.ts";
import { STUDIO_USER_CHANGE } from "./StudioUser.ts";

// CONSTANTS
const kOutsiderCodes: ReadonlySet<AccountsFailureCode> = new Set([
  "membership-required",
  "account-pending"
]);

export type StudioAccountsClient = Pick<
  AccountsClient,
  "me" | "replaceAvatar" | "logout"
>;

export interface StudioSignInOptions {
  accounts: StudioAccountsClient;
  /**
   * Asks the user to sign in, when the session cookie holds no account.
   * The notice tells them why.
   */
  signIn: (notice: string | null) => Promise<Member>;
  api: StudioClients;
  /**
   * Opens the shell's connection, joined with the account's peer profile.
   */
  connect: (profile: PeerMetadata, socket: URL) => Client;
  reload: () => void;
  /**
   * Keeps a copy of the account's preferences outside the server, such as
   * the desktop app's. Every change is written to it.
   */
  preferencesMirror?: PreferencesMirror;
}

export interface StudioSignedInOptions extends StudioSignInOptions {
  preferences: AccountPreferences;
  project: StudioProjectSettings;
}

export class StudioSignedIn extends EventTarget {
  static async resume(
    options: StudioSignInOptions,
    project: Promise<StudioProjectSettings>
  ): Promise<StudioSignedIn | null> {
    const overrides = options.api.preferences.list();
    overrides.catch(() => undefined);
    const member = await signedInMember(options.accounts);

    return member === null ?
      null :
      StudioSignedIn.#from(member, await overrides, await project, options);
  }

  static async signIn(
    options: StudioSignInOptions,
    notice: string | null = null
  ): Promise<StudioSignedIn> {
    const account = await options.signIn(notice);
    const [overrides, project] = await Promise.all([
      options.api.preferences.list(),
      StudioProjectSettings.open(options.api.project)
    ]);

    return StudioSignedIn.#from(account, overrides, project, options);
  }

  static #from(
    account: Member,
    overrides: Map<string, PreferenceOverrides>,
    project: StudioProjectSettings,
    options: StudioSignInOptions
  ): StudioSignedIn {
    return new StudioSignedIn(account, {
      ...options,
      preferences: new AccountPreferences(overrides, {
        accountId: account.id,
        client: options.api.preferences,
        mirror: options.preferencesMirror
      }),
      project
    });
  }

  readonly kind = "member";
  readonly online = true;
  readonly socket = socketUrl();
  readonly client: Client;
  readonly roster: AccountsRoster;
  readonly shares: StudioShareLinks;
  readonly agentTokens: StudioAgentTokens;
  readonly invitations: StudioInvitations;
  readonly renewal: SessionRenewal;
  readonly project: StudioProjectSettings;

  #account: Member;
  #accounts: StudioAccountsClient;
  #api: StudioClients;
  #preferences: AccountPreferences;
  #reload: () => void;

  constructor(
    account: Member,
    options: StudioSignedInOptions
  ) {
    super();
    this.#account = account;
    this.#accounts = options.accounts;
    this.#api = options.api;
    this.#preferences = options.preferences;
    this.#reload = options.reload;
    this.project = options.project;
    this.client = options.connect(
      toPeerProfileMetadata(this.identity),
      this.socket
    );
    this.roster = AccountsRoster.join(this.client, {
      confirm: options.api.confirm
    });
    this.shares = new StudioShareLinks(
      options.api.shares,
      this.roster,
      this.rights.allows("share")
    );
    this.agentTokens = new StudioAgentTokens(options.api.agentTokens);
    this.invitations = new StudioInvitations(options.api.invitations);
    this.renewal = new SessionRenewal({
      accountId: account.id,
      currentAccount: () => this.#accounts.me(),
      signIn: () => options.signIn(null),
      reload: options.reload
    });
    this.renewal.onRenewed(() => this.client.reconnect());
    this.client.on("unauthorized", () => {
      void this.renewal.renew();
    });
  }

  get account(): Member {
    return this.#account;
  }

  get identity(): PeerIdentity {
    const { username, id, avatar } = this.#account;

    return peerIdentity(username, id, avatar);
  }

  get rights(): ProjectRights {
    return this.project.rights;
  }

  get playTarget(): PlayTarget {
    return {
      project: this.project
    };
  }

  get sharedSections(): SharedSections {
    return this.project;
  }

  get preferences(): Preferences {
    return this.#preferences.preferences;
  }

  onPreferenceError(
    listener: (message: string) => void
  ): () => void {
    return this.#preferences.onError(listener);
  }

  exportProject(): Promise<FileDownload> {
    return this.#api.archive.download();
  }

  exportGame(
    assets: GameExportAssets
  ): Promise<FileDownload> {
    return this.#api.archive.downloadGame(assets);
  }

  async addPackage(
    addition: PackageAddition
  ): Promise<void> {
    try {
      await this.#api.project.addPackage(addition);
    }
    catch (error) {
      await this.project.load();

      throw error;
    }
    this.#reload();
  }

  auditPages(): AuditPages {
    return new AuditPages(this.#api.audit);
  }

  async replaceAvatar(
    image: Blob
  ): Promise<void> {
    this.#account = await this.#accounts.replaceAvatar(image);
    this.dispatchEvent(new Event(STUDIO_USER_CHANGE));
  }

  async signOut(): Promise<void> {
    try {
      await this.#accounts.logout();
    }
    finally {
      this.#reload();
    }
  }
}

async function signedInMember(
  accounts: StudioAccountsClient
): Promise<Member | null> {
  try {
    return await accounts.me();
  }
  catch (error) {
    if (
      error instanceof AccountsRequestError &&
      kOutsiderCodes.has(error.code)
    ) {
      return null;
    }

    throw error;
  }
}
