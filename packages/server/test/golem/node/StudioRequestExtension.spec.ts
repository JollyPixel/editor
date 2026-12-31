// Import Node.js Dependencies
import {
  describe,
  test,
  type TestContext
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import type {
  PeerIdentity,
  RoomContext
} from "@jolly-pixel/network";

// Import Internal Dependencies
import { GOLEM_ASSET_ID_MAX_LENGTH } from "#src/golem/assetIdSchema.ts";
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
import { studioRequestCommandProtocol } from "#src/golem/studioRequest.schema.ts";

// CONSTANTS
const kCapture: StudioRequestBody = {
  action: "capture",
  target: { kind: "asset", assetId: "map" },
  frames: 60
};
const kSnapshot: StudioRequestBody = {
  action: "snapshot",
  target: { kind: "asset", assetId: "map" },
  size: 512
};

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

class RequestRoom {
  readonly sent: [clientId: string, message: StudioRequestMessage][] = [];
  readonly extension: StudioRequestExtension;

  constructor(
    t: TestContext,
    timeoutMs?: number
  ) {
    this.extension = new StudioRequestExtension({ timeoutMs });
    t.after(() => this.extension.dispose());
  }

  get answers(): [clientId: string, error: string | null | undefined][] {
    return this.sent.map(([clientId, message]) => [
      clientId,
      "error" in message ? message.error : undefined
    ]);
  }

  targets(
    clientId: string,
    assetIds: string[],
    identity = person(clientId.split("-")[0])
  ): void {
    this.extension.onMessage(clientId, {
      type: STUDIO_REQUEST_TARGETS,
      assetIds,
      play: clientId.endsWith("play")
    }, this.#context(identity));
  }

  ask(
    body = kCapture,
    clientId = "golem-1",
    identity = golem("alice")
  ): void {
    this.extension.onMessage(clientId, {
      type: STUDIO_REQUEST_ASK,
      requestId: "r1",
      body
    }, this.#context(identity));
  }

  reply(
    clientId: string,
    result: unknown
  ): void {
    this.extension.onMessage(clientId, {
      type: STUDIO_REQUEST_REPLY,
      requestId: "1",
      error: null,
      result
    }, this.#context(person("alice")));
  }

  #context(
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

describe("StudioRequestExtension", () => {
  test("asks the owner's latest studio holding the target, and relays its answer once", (t) => {
    const room = new RequestRoom(t);
    room.targets("alice-2", ["map"]);
    room.targets("alice-1", ["map"]);
    room.targets("bob-1", ["map"]);
    room.targets("alice-2", ["map", "scene"]);
    room.targets("alice-3", ["scene"]);

    room.ask();
    room.reply("bob-1", "forged");
    room.reply("alice-2", { version: 1 });
    room.reply("alice-2", "twice");

    assert.deepEqual(room.sent, [
      ["alice-2", { type: "studio-requests:asked", requestId: "1", body: kCapture }],
      ["golem-1", {
        type: "studio-requests:replied",
        requestId: "r1",
        error: null,
        result: { version: 1 }
      }]
    ]);
  });

  test("captures only a studio holding the target, but snapshots the owner's latest one", (t) => {
    const room = new RequestRoom(t);
    room.targets("bob-play", ["map"]);
    room.ask();
    room.ask({ ...kCapture, target: { kind: "play" } });
    room.ask(kSnapshot);
    room.targets("alice-play", ["map"]);
    room.targets("alice-1", []);
    room.ask({ ...kCapture, target: { kind: "play" } });
    room.ask(kSnapshot);
    room.ask({ ...kSnapshot, target: { kind: "asset", assetId: "scene" } });

    assert.deepEqual(room.answers, [
      ["golem-1", "No studio of your owner has asset map open: ask them to open it."],
      [
        "golem-1",
        "No studio of your owner plays with the profiler: ask them to start \"Play with profiler\"."
      ],
      ["golem-1", "No studio of your owner is open: ask them to open the studio."],
      ["alice-play", undefined],
      ["alice-play", undefined],
      ["alice-1", undefined]
    ]);
  });

  test("waits for the studio longer than the studio's own time budget", () => {
    assert.ok(studioRequestTimeoutMs(kCapture) > studioCaptureTimeoutMs(kCapture.frames));
    assert.ok(studioRequestTimeoutMs(kSnapshot) > STUDIO_SNAPSHOT_TIMEOUT_MS);
  });

  test("lets only golems ask, and only people publish targets", (t) => {
    const room = new RequestRoom(t);
    room.targets("alice-golem", ["map"], {
      ...golem("alice"),
      profile: {
        ...golem("alice").profile,
        peerId: "alice"
      }
    });

    room.ask(kCapture, "alice-1", person("alice"));
    room.ask();

    assert.deepEqual(room.answers, [
      ["alice-1", "Only a golem asks the studio."],
      ["golem-1", "No studio of your owner has asset map open: ask them to open it."]
    ]);
  });

  test("fails the request when the studio leaves or is late, and drops it when the golem leaves", (t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const room = new RequestRoom(t, 5);
    room.targets("alice-1", ["map"]);
    room.targets("alice-2", ["scene"]);
    const scene: StudioRequestBody = {
      ...kCapture,
      target: { kind: "asset", assetId: "scene" }
    };

    room.ask();
    room.extension.onClientDisconnect("alice-1");
    room.ask(scene);
    room.ask(scene, "golem-2");
    room.extension.onClientDisconnect("golem-2");
    t.mock.timers.tick(5);

    assert.deepEqual(room.answers.filter(([, error]) => error !== undefined), [
      ["golem-1", "The studio closed before it answered."],
      ["golem-1", "The studio did not answer within 0.005 s."]
    ]);
  });

  test("bounds the asset ids a studio publishes", () => {
    const targets = {
      type: STUDIO_REQUEST_TARGETS,
      play: false
    };

    for (const [length, accepted] of [
      [GOLEM_ASSET_ID_MAX_LENGTH, true],
      [GOLEM_ASSET_ID_MAX_LENGTH + 1, false]
    ] as const) {
      const parsed = studioRequestCommandProtocol.schema.safeParse({
        ...targets,
        assetIds: ["x".repeat(length)]
      });

      assert.equal(parsed.success, accepted);
    }
  });

  test("answers nothing once disposed", (t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const room = new RequestRoom(t, 5);
    room.targets("alice-1", ["map"]);
    room.ask();

    room.extension.dispose();
    t.mock.timers.tick(5);

    assert.deepEqual(room.answers, [["alice-1", undefined]]);
  });
});
