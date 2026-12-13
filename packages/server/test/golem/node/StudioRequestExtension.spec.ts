// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";
import { setTimeout } from "node:timers/promises";

// Import Third-party Dependencies
import type {
  PeerIdentity,
  RoomContext
} from "@jolly-pixel/network";

// Import Internal Dependencies
import { StudioRequestExtension } from "#src/golem/node/StudioRequestExtension.ts";
import {
  STUDIO_REQUEST_ASK,
  STUDIO_REQUEST_REPLY,
  STUDIO_REQUEST_TARGETS,
  STUDIO_SNAPSHOT_TIMEOUT_MS,
  studioCaptureTimeoutMs,
  studioRequestTimeoutMs,
  type StudioRequestBody,
  type StudioRequestMessage
} from "#src/golem/studioRequest.ts";

// CONSTANTS
const kCapture: StudioRequestBody = {
  action: "capture",
  target: { kind: "asset", assetId: "map" },
  frames: 60
};

class FakeRoom {
  readonly sent: [clientId: string, message: StudioRequestMessage][] = [];

  context(
    identity: PeerIdentity
  ): RoomContext {
    return {
      identity,
      room: {
        broadcast: () => undefined,
        sendTo: (clientId, payload) => {
          this.sent.push([clientId, payload as StudioRequestMessage]);
        }
      }
    };
  }
}

function person(
  memberId: string
): PeerIdentity {
  return {
    subject: memberId,
    role: "member",
    profile: { username: memberId, peerId: memberId }
  };
}

function golem(
  ownerId: string
): PeerIdentity {
  return {
    subject: `agent:${ownerId}-golem`,
    role: "member",
    profile: { username: "Golem", peerId: `${ownerId}-golem`, via: "golem", ownerId }
  };
}

function setup(
  timeoutMs?: number
) {
  const room = new FakeRoom();
  const extension = new StudioRequestExtension({ timeoutMs });

  function targets(
    clientId: string,
    memberId: string,
    assetIds: string[],
    play = false
  ): void {
    extension.onMessage(clientId, {
      type: STUDIO_REQUEST_TARGETS,
      assetIds,
      play
    }, room.context(person(memberId)));
  }

  function ask(
    clientId: string,
    identity: PeerIdentity,
    body: StudioRequestBody = kCapture
  ): void {
    extension.onMessage(clientId, {
      type: STUDIO_REQUEST_ASK,
      requestId: "r1",
      body
    }, room.context(identity));
  }

  function reply(
    clientId: string,
    requestId: string,
    error: string | null,
    result: unknown
  ): void {
    extension.onMessage(clientId, {
      type: STUDIO_REQUEST_REPLY,
      requestId,
      error,
      result
    }, room.context(person("alice")));
  }

  return { room, extension, targets, ask, reply };
}

describe("StudioRequestExtension", () => {
  test("asks the owner's latest studio holding the target, and relays its answer", () => {
    const { room, targets, ask, reply } = setup();
    targets("alice-1", "alice", ["map"]);
    targets("bob-1", "bob", ["map"]);
    targets("alice-2", "alice", ["map", "scene"]);
    targets("alice-3", "alice", ["scene"]);

    ask("golem-1", golem("alice"));
    const [[shell, asked]] = room.sent;
    assert.equal(shell, "alice-2");
    assert.deepEqual(asked, { type: "studio-requests:asked", requestId: "1", body: kCapture });

    reply("bob-1", "1", null, "forged");
    reply("alice-2", "1", null, { version: 1 });
    reply("alice-2", "1", null, "twice");

    assert.deepEqual(room.sent.slice(1), [
      ["golem-1", { type: "studio-requests:replied", requestId: "r1", error: null, result: { version: 1 } }]
    ]);
  });

  test("asks the studio that published last, even when it published first", () => {
    const { room, targets, ask } = setup();
    targets("alice-1", "alice", ["map"]);
    targets("alice-2", "alice", ["map"]);
    targets("alice-1", "alice", ["map"]);

    ask("golem-1", golem("alice"));

    assert.deepEqual(room.sent.map(([clientId]) => clientId), ["alice-1"]);
  });

  test("waits for the studio longer than the studio's own capture budget", () => {
    assert.ok(studioRequestTimeoutMs(kCapture) > studioCaptureTimeoutMs(kCapture.frames));
  });

  test("refuses at once when no studio of the owner holds the target", () => {
    const { room, targets, ask } = setup();
    targets("bob-1", "bob", ["map"], true);

    ask("golem-1", golem("alice"));
    ask("golem-1", golem("alice"), { ...kCapture, target: { kind: "play" } });

    const answers = room.sent.map(([clientId, message]) => [
      clientId,
      message.type,
      "error" in message && message.error !== null
    ]);
    assert.deepEqual(answers, [
      ["golem-1", "studio-requests:replied", true],
      ["golem-1", "studio-requests:replied", true]
    ]);
  });

  test("asks for a snapshot the owner's studio holding the asset, else their latest studio", () => {
    const { room, targets, ask } = setup();
    const snapshot: StudioRequestBody = {
      action: "snapshot",
      target: { kind: "asset", assetId: "map" },
      size: 512
    };
    targets("alice-1", "alice", ["map"]);
    targets("alice-2", "alice", []);
    targets("bob-1", "bob", []);

    ask("golem-1", golem("alice"), snapshot);
    ask("golem-1", golem("alice"), { ...snapshot, target: { kind: "asset", assetId: "scene" } });
    ask("golem-2", golem("carol"), snapshot);

    assert.deepEqual(room.sent.map(([clientId, message]) => [
      clientId,
      "error" in message ? message.error : null
    ]), [
      ["alice-1", null],
      ["alice-2", null],
      ["golem-2", "No studio of your owner is open: ask them to open the studio."]
    ]);
  });

  test("gives a snapshot its own time budget", () => {
    assert.ok(studioRequestTimeoutMs({
      action: "snapshot",
      target: { kind: "asset", assetId: "map" },
      size: 512
    }) > STUDIO_SNAPSHOT_TIMEOUT_MS);
  });

  test("lets only golems ask, and only people publish targets", () => {
    const { room, extension, ask } = setup();
    extension.onMessage("golem-2", {
      type: STUDIO_REQUEST_TARGETS,
      assetIds: ["map"],
      play: false
    }, room.context(golem("alice")));

    ask("alice-1", person("alice"));
    ask("golem-1", golem("alice"));

    assert.deepEqual(room.sent.map(([clientId, message]) => [clientId, message.type]), [
      ["alice-1", "studio-requests:replied"],
      ["golem-1", "studio-requests:replied"]
    ]);
  });

  test("fails the request when the studio leaves or does not answer in time", async() => {
    const { room, extension, targets, ask } = setup(5);
    targets("alice-1", "alice", ["map"]);
    targets("alice-2", "alice", ["scene"]);

    ask("golem-1", golem("alice"));
    extension.onClientDisconnect("alice-1");
    ask("golem-1", golem("alice"), { ...kCapture, target: { kind: "asset", assetId: "scene" } });
    await setTimeout(20);

    const errors = room.sent
      .filter(([clientId]) => clientId === "golem-1")
      .map(([, message]) => ("error" in message ? message.error : null));
    assert.deepEqual(errors, [
      "The studio closed before it answered.",
      "The studio did not answer within 0.005 s."
    ]);
  });

  test("drops the request of a golem that leaves", async() => {
    const { room, extension, targets, ask } = setup(5);
    targets("alice-1", "alice", ["map"]);

    ask("golem-1", golem("alice"));
    extension.onClientDisconnect("golem-1");
    await setTimeout(20);

    assert.deepEqual(room.sent.map(([clientId]) => clientId), ["alice-1"]);
    extension.dispose();
  });
});
