// Import Third-party Dependencies
import {
  AccountsRequestError,
  type AccountsClient,
  type Guest
} from "@jolly-pixel/accounts";
import type { PeerMetadata } from "@jolly-pixel/network";
import type { Client } from "@jolly-pixel/network/client";
import type { Preferences } from "@jolly-pixel/preferences";
import type { ProjectRights } from "@jolly-pixel/server";
import {
  peerIdentity,
  type PeerIdentity
} from "@jolly-pixel/ui";
import { toPeerProfileMetadata } from "@jolly-pixel/ui/network";

// Import Internal Dependencies
import { socketUrl } from "../connection/socketUrl.ts";
import type { PlayTarget } from "../play/StudioPlay.ts";
import type {
  SharedSections,
  StudioProjectSettings
} from "../project/StudioProjectSettings.ts";

export interface StudioGuestOptions {
  accounts: Pick<AccountsClient, "enterAsGuest">;
  connect: (profile: PeerMetadata, socket: URL) => Client;
  /**
   * Kept in the browser: a guest has no account to store them.
   */
  preferences: Preferences;
  /**
   * Asks for an account, resolving to whether the guest now has one.
   */
  signIn: () => Promise<boolean>;
  reload: () => void;
}

export type GuestAdmission =
  | {
    status: "entered";
    user: StudioGuest;
  }
  | {
    status: "refused" | "full";
  };

export class StudioGuest extends EventTarget {
  static async enter(
    options: StudioGuestOptions,
    project: Promise<StudioProjectSettings>
  ): Promise<GuestAdmission> {
    try {
      const guest = await options.accounts.enterAsGuest();

      return {
        status: "entered",
        user: new StudioGuest(guest, await project, options)
      };
    }
    catch (error) {
      switch (error instanceof AccountsRequestError ? error.code : null) {
        case "guests-refused":
          return { status: "refused" };
        case "guests-full":
          return { status: "full" };
        default:
          throw error;
      }
    }
  }

  readonly kind = "guest";
  readonly online = true;
  readonly account = null;
  readonly renewal = null;
  readonly shares = null;
  readonly socket = socketUrl({ guest: true });
  readonly identity: PeerIdentity;
  readonly client: Client;
  readonly project: StudioProjectSettings;
  readonly preferences: Preferences;

  #signIn: () => Promise<boolean>;
  #reload: () => void;

  constructor(
    guest: Guest,
    project: StudioProjectSettings,
    options: StudioGuestOptions
  ) {
    super();
    this.identity = peerIdentity(guest.username, guest.id);
    this.project = project;
    this.preferences = options.preferences;
    this.#signIn = options.signIn;
    this.#reload = options.reload;
    this.client = options.connect(
      toPeerProfileMetadata(this.identity),
      this.socket
    );
    this.client.on("unauthorized", () => this.#reload());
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

  onPreferenceError(): () => void {
    return () => undefined;
  }

  async signIn(): Promise<void> {
    if (await this.#signIn()) {
      this.#reload();
    }
  }
}
