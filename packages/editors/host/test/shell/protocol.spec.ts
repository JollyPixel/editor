// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { peerIdentity } from "@jolly-pixel/ui";

// Import Internal Dependencies
import {
  parseFrameMessage,
  parseLaunchMessage,
  parseShellMessage,
  type LaunchMessage
} from "#src/shell/protocol.ts";

function launch(
  fields: object
): LaunchMessage | undefined {
  return parseLaunchMessage({
    type: "jolly-launch",
    target: "x",
    ...fields
  });
}

describe("parseFrameMessage", () => {
  test("keeps the known fields of a message only", () => {
    for (const message of [
      { type: "jolly-open-asset", target: "" },
      { type: "jolly-ready" },
      { type: "jolly-toggle-console" },
      { type: "jolly-session-refused" }
    ]) {
      assert.deepEqual(parseFrameMessage({ ...message, extra: true }), message);
    }
  });

  test("rejects malformed frame messages", () => {
    for (const data of [
      null,
      [],
      { type: "jolly-close", target: "a" },
      { type: "jolly-open-asset", target: 1 },
      { type: "jolly-open-asset" },
      { type: "jolly-editor-state", state: "loading" },
      { type: "jolly-launch", target: "a" },
      { type: "jolly-notification", id: "n-1", notification: { tone: "fatal", title: "Boom" } }
    ]) {
      assert.equal(parseFrameMessage(data), undefined, JSON.stringify(data));
    }
  });
});

describe("parseLaunchMessage", () => {
  test("drops each invalid optional field without dropping the launch", () => {
    assert.deepEqual(launch({
      tag: 1,
      reveal: 42,
      joinPeer: 1,
      followPeer: 1,
      appearance: { theme: "pink", density: "compact" },
      socket: "ws-sync",
      preferences: { runtime: "stats" },
      project: { layers: { render: [1] } },
      visible: "hidden",
      ports: { catalog: "not a port" }
    }), {
      type: "jolly-launch",
      target: "x",
      tag: undefined,
      reveal: undefined,
      joinPeer: undefined,
      followPeer: undefined,
      appearance: undefined,
      identity: null,
      socket: undefined,
      preferences: {},
      project: undefined,
      visible: true,
      ports: {}
    });
    assert.equal(launch({})?.visible, true);
    assert.equal(launch({ visible: false })?.visible, false);
  });

  test("rejects a launch without its type or target, and is no shell message", () => {
    for (const data of [
      { type: "jolly-launch" },
      { target: "x" },
      { type: "jolly-reveal", key: "k" }
    ]) {
      assert.equal(parseLaunchMessage(data), undefined, JSON.stringify(data));
    }
    assert.equal(parseShellMessage({ type: "jolly-launch", target: "x" }), undefined);
  });

  test("reads a trimmed identity with its avatar only, and nulls a blank or partial one", () => {
    const alice = { username: "alice", peerId: "p-1" };
    for (const [identity, expected] of [
      [{ ...alice, username: " alice " }, alice],
      [peerIdentity("alice", "p-1"), alice],
      [{ ...alice, avatar: "/a.webp" }, { ...alice, avatar: "/a.webp" }],
      [{ ...alice, avatar: 42 }, { ...alice, avatar: undefined }],
      [{ ...alice, username: "  " }, null],
      [{ ...alice, peerId: "" }, null],
      [{ username: "alice" }, null],
      ["alice", null],
      [undefined, null]
    ]) {
      assert.deepEqual(launch({ identity })?.identity, expected, JSON.stringify(identity));
    }
  });
});
