// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";

// Import Third-party Dependencies
import {
  OXLINT_CONFIG_FILE,
  type ScriptDiagnostic,
  type ScriptOutline
} from "@jolly-pixel/scripting";

// Import Internal Dependencies
import { TextEdit } from "#src/model/TextEdit.ts";
import { ScriptLintFeed } from "#src/network/ScriptLintFeed.ts";
import { ScriptOutlineFeed } from "#src/network/ScriptOutlineFeed.ts";
import type { ScriptLinter } from "#src/network/ScriptLintRelay.ts";
import { ScriptSession } from "../helpers/ScriptSession.ts";

// CONSTANTS
const kText = "let a = 1;";
const kDiagnostic: ScriptDiagnostic = {
  start: 4,
  length: 1,
  severity: "warning",
  message: "'a' is declared but never used.",
  code: "eslint(no-unused-vars)"
};

function describeOutline(
  name: string
): ScriptOutline {
  return {
    behaviors: [
      {
        name,
        certain: true,
        bases: ["Behavior"],
        requires: [],
        properties: [],
        signals: [],
        methods: []
      }
    ],
    signals: []
  };
}

async function openLint(
  lint: ScriptLinter,
  files: Record<string, string> = {}
) {
  const session = new ScriptSession(kText, { path: "scripts/Player.ts", files, lint });

  return {
    session,
    async join(
      clientId: string
    ) {
      const peer = await session.join(clientId);
      const feed = new ScriptLintFeed(peer.room, () => peer.document.text);
      const reports: Array<readonly ScriptDiagnostic[]> = [];
      feed.on("change", (diagnostics) => reports.push(diagnostics));

      return {
        ...peer,
        feed,
        reports,
        async request(): Promise<void> {
          feed.request();
          await session.upload(peer);
          await setImmediate();
          session.deliver(peer);
        }
      };
    }
  };
}

describe("script outline", () => {
  test("reaches every peer, reads each text once and reports an outline only when it differs", async() => {
    const read: string[] = [];
    const session = new ScriptSession("A", {
      readOutline: (text) => {
        read.push(text);

        return Promise.resolve(text === "" ? null : describeOutline(text));
      }
    });
    const peers = [await session.join("A"), await session.join("B")];
    const feeds = peers.map(({ room }) => new ScriptOutlineFeed(room));
    const received: ScriptOutline[][] = [[], []];
    feeds.forEach((feed, index) => feed.on("change", (outline) => received[index].push(outline)));
    async function request(): Promise<number[]> {
      feeds[0].request();
      await session.upload(peers[0]);
      await setImmediate();

      return peers.map((peer) => session.deliver(peer).length);
    }

    assert.deepEqual([await request(), await request()], [[1, 1], [1, 1]]);
    session.state.replace("");
    assert.deepEqual(await request(), [1, 1]);
    session.state.replace("B");
    await request();

    assert.deepEqual(read, ["A", "", "B"]);
    const reported = [describeOutline("A"), describeOutline("B")];
    assert.deepEqual(received, [reported, reported]);
    assert.deepEqual(feeds[0].outline, describeOutline("B"));

    feeds[1].dispose();
    session.state.replace("C");
    await request();
    assert.deepEqual(feeds.map(({ outline }) => outline), [describeOutline("C"), describeOutline("B")]);
  });

  test("answers without an outline when the server cannot read one", async() => {
    const session = new ScriptSession("A", { readOutline: () => Promise.resolve(null) });
    const peer = await session.join("A");
    const feed = new ScriptOutlineFeed(peer.room);

    feed.request();
    await session.upload(peer);
    await setImmediate();
    session.deliver(peer);
    await feed.answered;

    assert.equal(feed.outline, null);
  });

  test("answers without an outline when reading fails, and reads the same text again", async(context) => {
    const logged = context.mock.method(console, "error", () => undefined);
    let reads = 0;
    const session = new ScriptSession("A", {
      readOutline: async(text) => {
        reads++;
        if (reads === 1) {
          throw new Error("The parser crashed.");
        }

        return describeOutline(text);
      }
    });
    const peer = await session.join("A");
    const feed = new ScriptOutlineFeed(peer.room);
    async function request(): Promise<void> {
      feed.request();
      await session.upload(peer);
      await setImmediate();
      session.deliver(peer);
    }

    await request();
    await feed.answered;
    assert.equal(feed.outline, null);
    assert.equal(logged.mock.callCount(), 1);

    await request();
    assert.deepEqual(feed.outline, describeOutline("A"));
  });
});

describe("script lint", () => {
  test("answers only the requesting peer, and lints again only when .oxlintrc.json changes", async() => {
    const calls: unknown[] = [];
    const files: Record<string, string> = {};
    const { session, join } = await openLint((text, options) => {
      calls.push({ text, ...options });

      return Promise.resolve([kDiagnostic]);
    }, files);
    const alice = await join("A");
    const bob = await join("B");

    await alice.request();
    await alice.request();
    files[OXLINT_CONFIG_FILE] = "{}";
    await alice.request();
    session.deliver(session.peers[1]);

    const path = "scripts/Player.ts";
    assert.deepEqual(calls, [
      { text: kText, path, config: null },
      { text: kText, path, config: "{}" }
    ]);
    assert.deepEqual(alice.reports, [[kDiagnostic], [kDiagnostic], [kDiagnostic]]);
    assert.deepEqual(bob.reports, []);

    alice.feed.dispose();
    await alice.request();
    assert.equal(alice.reports.length, 3);
  });

  test("runs one lint at a time, then the newest text, and drops the report of the older one", async() => {
    const linted: string[] = [];
    const runs: PromiseWithResolvers<ScriptDiagnostic[]>[] = [];
    const { session, join } = await openLint((text) => {
      linted.push(text);
      const run = Promise.withResolvers<ScriptDiagnostic[]>();
      runs.push(run);

      return run.promise;
    });
    const alice = await join("A");

    await alice.request();
    alice.document.edit(TextEdit.insertion(0, "\n"));
    await alice.request();
    assert.deepEqual(linted, [kText]);

    runs[0].resolve([]);
    await setImmediate();
    assert.deepEqual(linted, [kText, `\n${kText}`]);

    runs[1].resolve([kDiagnostic]);
    await setImmediate();
    session.deliver(session.peers[0]);
    assert.deepEqual(alice.reports, [[kDiagnostic]]);
  });

  test("goes on after a failed lint, without the peers that left meanwhile", async(t) => {
    const logged = t.mock.method(console, "error", () => undefined);
    const linted: string[] = [];
    const failing = Promise.withResolvers<ScriptDiagnostic[]>();
    const { session, join } = await openLint((text) => {
      linted.push(text);

      return linted.length === 1 ? failing.promise : Promise.resolve([kDiagnostic]);
    });
    const alice = await join("A");
    const bob = await join("B");

    await alice.request();
    await bob.request();
    session.server.extension.onClientDisconnect("B");
    failing.reject(new Error("oxlint crashed"));
    await setImmediate();
    assert.equal(logged.mock.callCount(), 1);
    assert.equal(linted.length, 1);

    await alice.request();
    assert.deepEqual(alice.reports, [[kDiagnostic]]);
  });
});
