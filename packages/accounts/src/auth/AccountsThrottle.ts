// Import Third-party Dependencies
import { addressBlock } from "@jolly-pixel/network/node";
import {
  RateLimiterMemory,
  RateLimiterRes
} from "rate-limiter-flexible";

// Import Internal Dependencies
import type { Username } from "../account/Username.ts";
import { AccountsThrottledError } from "./errors/AccountsThrottledError.ts";

// CONSTANTS
const kDefaultAttempts = 10;
const kDefaultUsernameAttempts = 100;
const kDefaultRegistrations = 10;
const kDefaultWindowMs = 15 * 60 * 1_000;

export interface AccountsThrottleOptions {
  /**
   * Failed logins allowed per client address within `windowMs`.
   * @default 10
   */
  attempts?: number;
  /**
   * Failed logins allowed per username, from every address together, within
   * `windowMs`.
   * @default 100
   */
  usernameAttempts?: number;
  /**
   * Registrations allowed per client address within `windowMs`.
   * @default 10
   */
  registrations?: number;
  /**
   * @default 900_000
   */
  windowMs?: number;
}

interface Reservation {
  limiter: RateLimiterMemory;
  key: string;
}

export class AccountsThrottle {
  #addressLogins: RateLimiterMemory;
  #usernameLogins: RateLimiterMemory;
  #registrations: RateLimiterMemory;

  constructor(
    options: AccountsThrottleOptions = {}
  ) {
    const {
      attempts = kDefaultAttempts,
      usernameAttempts = kDefaultUsernameAttempts,
      registrations = kDefaultRegistrations,
      windowMs = kDefaultWindowMs
    } = options;
    const duration = Math.ceil(windowMs / 1_000);
    this.#addressLogins = new RateLimiterMemory({
      points: attempts,
      duration
    });
    this.#usernameLogins = new RateLimiterMemory({
      points: usernameAttempts,
      duration
    });
    this.#registrations = new RateLimiterMemory({
      points: registrations,
      duration
    });
  }

  async reserveLogin(
    username: Username,
    address: string
  ): Promise<void> {
    const retryAfterMs = await reserve([
      {
        limiter: this.#usernameLogins,
        key: userKey(username)
      },
      {
        limiter: this.#addressLogins,
        key: addressKey(address)
      }
    ]);
    if (retryAfterMs > 0) {
      throw new AccountsThrottledError(
        retryAfterMs,
        "too many failed sign-in attempts"
      );
    }
  }

  async forgiveLogin(
    username: Username,
    address: string
  ): Promise<void> {
    await Promise.all([
      this.#usernameLogins.delete(userKey(username)),
      this.#addressLogins.reward(addressKey(address), 1)
    ]);
  }

  async reserveRegistration(
    address: string
  ): Promise<void> {
    const retryAfterMs = await reserve([
      {
        limiter: this.#registrations,
        key: addressKey(address)
      }
    ]);
    if (retryAfterMs > 0) {
      throw new AccountsThrottledError(
        retryAfterMs,
        "too many registrations"
      );
    }
  }
}

async function reserve(
  reservations: Reservation[]
): Promise<number> {
  const outcomes = await Promise.allSettled(
    reservations.map(({ limiter, key }) => limiter.consume(key))
  );
  const waits = outcomes.flatMap((outcome) => {
    if (outcome.status === "fulfilled") {
      return [];
    }
    if (outcome.reason instanceof RateLimiterRes) {
      return [outcome.reason.msBeforeNext];
    }

    throw outcome.reason;
  });
  if (waits.length === 0) {
    return 0;
  }

  await Promise.all(
    reservations
      .filter((_reservation, index) => outcomes[index].status === "fulfilled")
      .map(({ limiter, key }) => limiter.reward(key, 1))
  );

  return Math.max(1, ...waits);
}

function userKey(
  username: Username
): string {
  return `user:${username.key}`;
}

function addressKey(
  address: string
): string {
  return `ip:${addressBlock(address)}`;
}
