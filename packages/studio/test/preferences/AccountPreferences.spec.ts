// Import Node.js Dependencies
import { randomUUID } from "node:crypto";
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";

// Import Third-party Dependencies
import type { PreferenceOverrides } from "@jolly-pixel/preferences";

// Import Internal Dependencies
import { STUDIO_PREFERENCES } from "../../shared/preferences.ts";
import {
  AccountPreferences,
  type AccountPreferencesClient
} from "../../src/preferences/AccountPreferences.ts";
import type {
  MirroredPreferences,
  PreferencesMirror
} from "../../src/preferences/PreferencesMirror.ts";

type ScopeOverrides = [string, PreferenceOverrides];

class RecordingClient implements AccountPreferencesClient {
  readonly sent: ScopeOverrides[] = [];
  #replies: PromiseWithResolvers<void>[] = [];

  async list(): Promise<Map<string, PreferenceOverrides>> {
    return new Map();
  }

  async replace(
    scope: string,
    overrides: PreferenceOverrides
  ): Promise<PreferenceOverrides> {
    this.sent.push([scope, overrides]);
    const reply = Promise.withResolvers<void>();
    this.#replies.push(reply);
    await reply.promise;

    return overrides;
  }

  answer(
    error?: Error
  ): void {
    const reply = this.#replies.shift();
    if (error === undefined) {
      reply?.resolve();
    }
    else {
      reply?.reject(error);
    }
  }
}

class MemoryMirror implements PreferencesMirror {
  readonly written: ScopeOverrides[] = [];
  #failure: Error | null;

  constructor(
    failure: Error | null = null
  ) {
    this.#failure = failure;
  }

  async read(): Promise<MirroredPreferences> {
    return {};
  }

  async write(
    scope: string,
    overrides: PreferenceOverrides
  ): Promise<void> {
    this.written.push([scope, overrides]);
    if (this.#failure !== null) {
      throw this.#failure;
    }
  }
}

function open(
  client: AccountPreferencesClient,
  channel: string | null = null,
  mirror?: PreferencesMirror
): AccountPreferences {
  return new AccountPreferences([], {
    accountId: "alice",
    client,
    channel: channel === null ? null : new BroadcastChannel(channel),
    mirror
  });
}

describe("AccountPreferences", () => {
  test("sends and mirrors only the latest overrides once the pending write answers", async() => {
    const client = new RecordingClient();
    const mirror = new MemoryMirror();
    using account = open(client, null, mirror);

    account.preferences.assign(STUDIO_PREFERENCES, "theme", "dark");
    account.preferences.assign(STUDIO_PREFERENCES, "theme", "light");
    account.preferences.assign(STUDIO_PREFERENCES, "density", "compact");
    client.answer();
    await setImmediate();
    client.answer();

    const expected = [
      ["studio", { theme: "dark" }],
      ["studio", { theme: "light", density: "compact" }]
    ];
    assert.deepEqual(client.sent, expected);
    assert.deepEqual(mirror.written, expected);
  });

  test("applies another tab's change without sending or mirroring it again", async() => {
    const channel = randomUUID();
    const writer = new RecordingClient();
    const reader = new RecordingClient();
    const writerMirror = new MemoryMirror();
    const readerMirror = new MemoryMirror();
    using first = open(writer, channel, writerMirror);
    using second = open(reader, channel, readerMirror);
    const received = new Promise((resolve) => {
      second.preferences.watch(STUDIO_PREFERENCES, resolve);
    });

    first.preferences.assign(STUDIO_PREFERENCES, "theme", "dark");
    await received;

    assert.equal(second.preferences.values(STUDIO_PREFERENCES).theme, "dark");
    assert.deepEqual(writerMirror.written, [["studio", { theme: "dark" }]]);
    assert.deepEqual(reader.sent, []);
    assert.deepEqual(readerMirror.written, []);
  });

  test("reports a write the server refused", async() => {
    const client = new RecordingClient();
    using account = open(client);
    const failed = new Promise<string>((resolve) => {
      account.onError(resolve);
    });

    account.preferences.assign(STUDIO_PREFERENCES, "theme", "dark");
    client.answer(new Error("no valid session"));

    assert.equal(await failed, "Preferences not saved: no valid session");
  });

  test("reports a change the mirror refused", async() => {
    const client = new RecordingClient();
    const mirror = new MemoryMirror(new Error("disk full"));
    using account = open(client, null, mirror);
    const failed = new Promise<string>((resolve) => {
      account.onError(resolve);
    });

    account.preferences.assign(STUDIO_PREFERENCES, "theme", "dark");

    assert.equal(
      await failed,
      "Preferences not saved on this machine: disk full"
    );
  });
});
