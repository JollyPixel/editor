// Import Internal Dependencies
import type { ExternalIdentity } from "../identity/ExternalIdentity.ts";
import {
  randomToken,
  type AuthorizationRequest,
  type OAuthProvider
} from "../providers/OAuthProvider.ts";
import type { NextPath } from "./NextPath.ts";

// CONSTANTS
const kDefaultCapacity = 10_000;

export interface ProviderStage {
  stage: "provider";
  provider: OAuthProvider;
  request: AuthorizationRequest;
  destination: NextPath;
}

export interface UsernameStage {
  stage: "username";
  provider: OAuthProvider;
  identity: ExternalIdentity;
  destination: NextPath;
}

export type PendingSignIn = ProviderStage | UsernameStage;

export type PendingStage = PendingSignIn["stage"];

export type PendingSignInAt<TStage extends PendingStage> = Extract<PendingSignIn, { stage: TStage; }>;

interface Entry {
  pending: PendingSignIn;
  expiresAt: number;
}

export interface PendingSignInsOptions {
  /**
   * How long a sign-in stays pending, in milliseconds.
   */
  timeout: number;
  /**
   * Sign-ins kept at once; opening one more drops the oldest.
   * @default 10_000
   */
  capacity?: number;
  /**
   * Current time, in milliseconds since the epoch.
   * @default Date.now
   */
  clock?: () => number;
}

export class PendingSignIns {
  #entries = new Map<string, Entry>();
  #timeout: number;
  #capacity: number;
  #clock: () => number;

  constructor(
    options: PendingSignInsOptions
  ) {
    this.#timeout = options.timeout;
    this.#capacity = options.capacity ?? kDefaultCapacity;
    this.#clock = options.clock ?? Date.now;
  }

  open(
    pending: PendingSignIn
  ): string {
    this.#prune();
    const ticket = randomToken();
    this.#entries.set(ticket, {
      pending,
      expiresAt: this.#clock() + this.#timeout
    });

    return ticket;
  }

  peek<TStage extends PendingStage>(
    ticket: string | undefined,
    stage: TStage
  ): PendingSignInAt<TStage> | null {
    if (ticket === undefined) {
      return null;
    }
    const entry = this.#entries.get(ticket);
    if (entry === undefined || entry.expiresAt <= this.#clock()) {
      this.#entries.delete(ticket);

      return null;
    }

    return isAt(entry.pending, stage) ? entry.pending : null;
  }

  close(
    ticket: string | undefined
  ): void {
    if (ticket !== undefined) {
      this.#entries.delete(ticket);
    }
  }

  #prune(): void {
    const now = this.#clock();
    for (const [ticket, entry] of this.#entries) {
      if (entry.expiresAt <= now) {
        this.#entries.delete(ticket);
      }
    }
    for (const ticket of this.#entries.keys()) {
      if (this.#entries.size < this.#capacity) {
        break;
      }
      this.#entries.delete(ticket);
    }
  }
}

function isAt<TStage extends PendingStage>(
  pending: PendingSignIn,
  stage: TStage
): pending is PendingSignInAt<TStage> {
  return pending.stage === stage;
}
