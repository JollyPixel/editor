// Import Third-party Dependencies
import {
  type PreferenceChange,
  type PreferenceOverrides,
  Preferences
} from "@jolly-pixel/preferences";
import * as z from "zod";
import { errorMessage } from "@jolly-pixel/utils";
import { preferenceOverridesSchema } from "@jolly-pixel/server";

// Import Internal Dependencies
import type { PreferencesClient } from "./PreferencesClient.ts";
import type { PreferencesMirror } from "./PreferencesMirror.ts";
import { ScopeOutbox } from "./ScopeOutbox.ts";

// CONSTANTS
export const PREFERENCES_CHANNEL = "jolly-pixel:preferences";
const kBroadcastSchema = z.object({
  accountId: z.string(),
  scope: z.string(),
  overrides: preferenceOverridesSchema
});

export type AccountPreferencesClient = Pick<
  PreferencesClient,
  "list" | "replace"
>;

export interface AccountPreferencesOptions {
  accountId: string;
  client: AccountPreferencesClient;
  /**
   * Keeps the other tabs of this browser in sync. `null` disables it.
   * @default new BroadcastChannel(PREFERENCES_CHANNEL)
   */
  channel?: BroadcastChannel | null;
  /**
   * A copy of the preferences kept outside the server, such as the desktop
   * app's. Every change is written to it.
   */
  mirror?: PreferencesMirror;
}

export class AccountPreferences implements Disposable {
  readonly preferences: Preferences;

  #accountId: string;
  #channel: BroadcastChannel | null;
  #outboxes: ScopeOutbox[];
  #errorListeners = new Set<(message: string) => void>();

  constructor(
    overrides: Iterable<readonly [string, PreferenceOverrides]>,
    options: AccountPreferencesOptions
  ) {
    this.#accountId = options.accountId;
    const { client, mirror } = options;
    this.#outboxes = [
      this.#outbox(
        "Preferences not saved",
        (scope, overrides) => client.replace(scope, overrides)
      )
    ];
    if (mirror !== undefined) {
      this.#outboxes.push(this.#outbox(
        "Preferences not saved on this machine",
        (scope, overrides) => mirror.write(scope, overrides)
      ));
    }
    this.#channel = options.channel === undefined ?
      new BroadcastChannel(PREFERENCES_CHANNEL) :
      options.channel;
    this.#channel?.addEventListener("message", this.#onMessage);
    this.preferences = new Preferences({
      overrides,
      write: (change) => this.#write(change)
    });
  }

  onError(
    listener: (message: string) => void
  ): () => void {
    this.#errorListeners.add(listener);

    return () => {
      this.#errorListeners.delete(listener);
    };
  }

  [Symbol.dispose](): void {
    this.#channel?.removeEventListener("message", this.#onMessage);
    this.#channel?.close();
  }

  #write(
    change: PreferenceChange
  ): void {
    this.#channel?.postMessage({
      accountId: this.#accountId,
      scope: change.scope,
      overrides: change.overrides
    });
    for (const outbox of this.#outboxes) {
      outbox.post(change.scope, change.overrides);
    }
  }

  #outbox(
    failure: string,
    deliver: (
      scope: string,
      overrides: PreferenceOverrides
    ) => Promise<unknown>
  ): ScopeOutbox {
    return new ScopeOutbox(async(scope, overrides) => {
      try {
        await deliver(scope, overrides);
      }
      catch (error) {
        this.#report(`${failure}: ${errorMessage(error)}`);
      }
    });
  }

  #report(
    message: string
  ): void {
    for (const listener of this.#errorListeners) {
      listener(message);
    }
  }

  readonly #onMessage = (
    event: MessageEvent
  ): void => {
    const message = kBroadcastSchema.safeParse(event.data);
    if (message.success && message.data.accountId === this.#accountId) {
      this.preferences.receive(message.data.scope, message.data.overrides);
    }
  };
}
