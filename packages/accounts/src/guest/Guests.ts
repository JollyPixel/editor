// Import Node.js Dependencies
import type { IncomingHttpHeaders } from "node:http";

// Import Third-party Dependencies
import type { PeerIdentity } from "@jolly-pixel/network";
import { Emitter } from "@openally/emitt";

// Import Internal Dependencies
import type { AccountDirectory } from "../AccountDirectory.ts";
import type { Requester } from "../Accounts.ts";
import type { SessionCookie } from "../session/SessionCookie.ts";
import { GuestsRefusedError } from "./errors/GuestsRefusedError.ts";
import type { Guest } from "./Guest.ts";
import { GuestPass } from "./GuestPass.ts";

export interface GuestEntry {
  guest: Guest;
  /**
   * `Set-Cookie` header value that keeps the guest's name.
   */
  cookie: string;
}

export interface GuestsOptions {
  accounts: Pick<AccountDirectory, "claimed">;
  cookie: SessionCookie;
  /**
   * @default false
   */
  open?: boolean;
}

type GuestsEventMap = {
  closed: () => void;
};

export class Guests {
  #accounts: Pick<AccountDirectory, "claimed">;
  #cookie: SessionCookie;
  #open: boolean;
  #events = new Emitter<GuestsEventMap>();

  constructor(
    options: GuestsOptions
  ) {
    this.#accounts = options.accounts;
    this.#cookie = options.cookie;
    this.#open = options.open ?? false;
  }

  get admitted(): boolean {
    return this.#open && this.#accounts.claimed;
  }

  replaceOpen(
    open: boolean
  ): void {
    const closes = this.#open && !open;
    this.#open = open;
    if (closes) {
      this.#events.emit("closed");
    }
  }

  enter(
    requester: Requester
  ): GuestEntry {
    if (!this.admitted) {
      throw new GuestsRefusedError();
    }
    const pass = GuestPass.read(requester.headers, this.#cookie) ??
      GuestPass.mint();

    return {
      guest: pass.guest,
      cookie: this.#cookie.issue(pass.token, requester.secure)
    };
  }

  identity(
    headers: IncomingHttpHeaders
  ): PeerIdentity | null {
    return this.admitted ?
      GuestPass.read(headers, this.#cookie)?.identity ?? null :
      null;
  }

  watchClosed(
    listener: () => void
  ): () => void {
    return this.#events.subscribe("closed", listener);
  }
}
