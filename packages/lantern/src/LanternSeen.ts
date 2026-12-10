// Import Third-party Dependencies
import type { StorageAdapter } from "@jolly-pixel/ui";

// Import Internal Dependencies
import type { Tour } from "./tour/Tour.ts";
import type {
  Welcome,
  WelcomePath
} from "./welcome/Welcome.ts";

// CONSTANTS
const kKeyPrefix = "jolly-pixel:lantern:";
const kSuggestedPrefix = "jolly-pixel:lantern-suggested:";
const kWelcomePrefix = "jolly-pixel:lantern-welcome:";
const kMutedKey = "jolly-pixel:lantern-muted";
const kMuted = "1";
const kUnmuted = "0";
const kForgotten = "0";
const kValueSeparator = ":";

export class LanternSeen {
  #storage: StorageAdapter;

  constructor(
    storage: StorageAdapter
  ) {
    this.#storage = storage;
  }

  get muted(): boolean {
    return this.#storage.get(kMutedKey) === kMuted;
  }

  mute(): void {
    this.#storage.set(kMutedKey, kMuted);
  }

  unmute(): void {
    this.#storage.set(kMutedKey, kUnmuted);
  }

  has(
    tour: Tour
  ): boolean {
    return this.#read(kKeyPrefix + tour.id, tour.version) !== null;
  }

  record(
    tour: Tour
  ): void {
    this.#storage.set(
      kKeyPrefix + tour.id,
      String(tour.version)
    );
  }

  forget(
    ...tours: Tour[]
  ): void {
    for (const tour of tours) {
      this.#storage.set(kKeyPrefix + tour.id, kForgotten);
      this.#storage.set(kSuggestedPrefix + tour.id, kForgotten);
    }
  }

  suggested(
    tour: Tour
  ): boolean {
    return this.#read(kSuggestedPrefix + tour.id, tour.version) !== null;
  }

  recordSuggestion(
    tour: Tour
  ): void {
    this.#storage.set(
      kSuggestedPrefix + tour.id,
      String(tour.version)
    );
  }

  path(
    welcome: Welcome
  ): WelcomePath | null {
    const id = this.#read(kWelcomePrefix + welcome.id, welcome.version);

    return id === null ? null : welcome.path(id);
  }

  choose(
    welcome: Welcome,
    path: WelcomePath
  ): void {
    this.#storage.set(
      kWelcomePrefix + welcome.id,
      `${welcome.version}${kValueSeparator}${path.id}`
    );
  }

  forgetPath(
    welcome: Welcome
  ): void {
    this.#storage.set(kWelcomePrefix + welcome.id, kForgotten);
  }

  #read(
    key: string,
    version: number
  ): string | null {
    const stored = this.#storage.get(key) ?? kForgotten;
    const separator = stored.indexOf(kValueSeparator);
    const reached = Number(separator === -1 ? stored : stored.slice(0, separator));
    if (!Number.isInteger(reached) || reached < version) {
      return null;
    }

    return separator === -1 ? "" : stored.slice(separator + 1);
  }
}
