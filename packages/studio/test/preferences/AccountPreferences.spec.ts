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
import { AccountPreferences } from "../../src/preferences/AccountPreferences.ts";

interface AccountHarnessOptions {
  accountId?: string;
  channel?: string;
  mirrorFailure?: Error;
}

function accountHarness(
  options: AccountHarnessOptions = {}
) {
  const { accountId = "alice", channel, mirrorFailure } = options;
  const sent: unknown[] = [];
  const mirrored: unknown[] = [];
  const replies: PromiseWithResolvers<PreferenceOverrides>[] = [];
  const account = new AccountPreferences([], {
    accountId,
    client: {
      list: async() => new Map(),
      replace: (scope, overrides) => {
        sent.push([scope, overrides]);
        const reply = Promise.withResolvers<PreferenceOverrides>();
        replies.push(reply);

        return reply.promise;
      }
    },
    channel: channel === undefined ? null : new BroadcastChannel(channel),
    mirror: {
      read: async() => {
        return {};
      },
      write: async(scope, overrides) => {
        mirrored.push([scope, overrides]);
        if (mirrorFailure !== undefined) {
          throw mirrorFailure;
        }
      }
    }
  });

  return {
    sent,
    mirrored,
    replies,
    preferences: account.preferences,
    failure: () => new Promise<string>((resolve) => {
      account.onError(resolve);
    }),
    [Symbol.dispose]: () => account[Symbol.dispose]()
  };
}

describe("AccountPreferences", () => {
  test("sends and mirrors only the latest overrides once the pending write answers", async() => {
    using account = accountHarness();

    account.preferences.assign(STUDIO_PREFERENCES, "theme", "dark");
    account.preferences.assign(STUDIO_PREFERENCES, "theme", "light");
    account.preferences.assign(STUDIO_PREFERENCES, "density", "compact");
    account.replies[0].resolve({});
    await setImmediate();

    const expected = [
      ["studio", { theme: "dark" }],
      ["studio", { theme: "light", density: "compact" }]
    ];
    assert.deepEqual(account.sent, expected);
    assert.deepEqual(account.mirrored, expected);
  });

  test("applies the same account's change in another tab without sending or mirroring it again", async() => {
    const channel = randomUUID();
    using bob = accountHarness({ channel, accountId: "bob" });
    using writer = accountHarness({ channel });
    using reader = accountHarness({ channel });
    const received = new Promise((resolve) => {
      reader.preferences.watch(STUDIO_PREFERENCES, resolve);
    });

    bob.preferences.assign(STUDIO_PREFERENCES, "density", "compact");
    writer.preferences.assign(STUDIO_PREFERENCES, "theme", "dark");
    await received;

    assert.notEqual(reader.preferences.values(STUDIO_PREFERENCES).density, "compact");
    assert.equal(reader.preferences.values(STUDIO_PREFERENCES).theme, "dark");
    assert.deepEqual(writer.mirrored, [["studio", { theme: "dark" }]]);
    assert.deepEqual([reader.sent, reader.mirrored], [[], []]);
  });

  test("reports a write the server or the mirror refused", async() => {
    using refused = accountHarness();
    const serverFailure = refused.failure();
    refused.preferences.assign(STUDIO_PREFERENCES, "theme", "dark");
    refused.replies[0].reject(new Error("no valid session"));
    assert.equal(await serverFailure, "Preferences not saved: no valid session");

    using full = accountHarness({ mirrorFailure: new Error("disk full") });
    const mirrorFailure = full.failure();
    full.preferences.assign(STUDIO_PREFERENCES, "theme", "dark");
    assert.equal(await mirrorFailure, "Preferences not saved on this machine: disk full");
  });
});
