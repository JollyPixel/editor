// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  LiveAssetRoom,
  mockAssetRoom,
  roomBinding
} from "@jolly-pixel/asset-server/testing";
import {
  MessageParser,
  type NetworkCommandHeader
} from "@jolly-pixel/network";

// Import Internal Dependencies
import { voxelAnimationAssetKind } from "#src/index.ts";
import { animationCommandProtocol } from "#src/network/AnimationCommand.schema.ts";
import { voxelAnimationDocumentKind } from "#src/network/client.ts";
import type {
  AnimationCommand,
  AnimationNetworkCommand,
  AnimationSetSnapshot
} from "#src/network/types.ts";
import {
  clipAdded,
  key,
  keySet
} from "../helpers/clips.ts";

let seq = 0;

function networkCommand(
  command: AnimationCommand,
  overrides: Partial<NetworkCommandHeader> = {}
): AnimationNetworkCommand {
  seq++;

  return {
    ...command,
    clientId: "A",
    seq,
    timestamp: 1000 + seq,
    ...overrides
  };
}

async function setup() {
  const server = new LiveAssetRoom(voxelAnimationAssetKind());
  await server.receive("A", networkCommand(clipAdded("walk")));
  await server.receive("A", networkCommand(clipAdded("run")));

  const room = mockAssetRoom<AnimationNetworkCommand, AnimationSetSnapshot>("B");
  const { document } = voxelAnimationDocumentKind().syncDocument(room);

  function deliver(): void {
    for (const message of server.take<AnimationSetSnapshot>("B")) {
      room.receive(message);
    }
  }

  await server.connect("B");
  deliver();
  assert.deepEqual([...document.set.clipIds()], ["walk", "run"]);

  return {
    document,
    async settle(
      peer: AnimationCommand
    ): Promise<void> {
      await server.receive("A", networkCommand(peer));
      for (const sent of room.sent.splice(0)) {
        await server.receive("B", sent);
      }
      deliver();
      assert.deepEqual(document.set.toJSON(), server.state.toJSON());
    }
  };
}

describe("voxel-animation convergence", () => {
  test("a local key and a peer key on other ticks both land", async() => {
    const { document, settle } = await setup();

    document.writeKey("walk", "arm", "rotation", key(0, 10));
    await settle(keySet("arm", "rotation", key(12000, 90)));

    assert.deepEqual(document.set.clip("walk")?.toJSON().tracks, [
      { path: "arm", rotation: [key(0, 10), key(12000, 90)] }
    ]);
  });

  test("a key set in a clip a peer removed meanwhile is dropped everywhere", async() => {
    const { document, settle } = await setup();

    document.writeKey("run", "leg", "position", key(0, 1));
    await settle({ action: "clip-removed", id: "run" });

    assert.equal(document.set.has("run"), false);
  });

  test("concurrent renames of the rig settle on the last one received", async() => {
    const { document, settle } = await setup();

    document.renameRig("Humanoid");
    await settle({ action: "rig-renamed", rig: "Biped" });

    assert.equal(document.set.rig, "Humanoid");
  });
});

test("arbitration refuses an undo removing a clip that a peer edited after its basis", () => {
  const { kind, create, commands } = voxelAnimationAssetKind();
  const state = create("asset");
  state.apply(clipAdded("walk"));
  const live = commands?.live?.(roomBinding({ kind, state }));
  assert.ok(live);
  assert.equal(live.arbitrate(networkCommand({ action: "clip-removed", id: "run" })), null);
  live.arbitrate(networkCommand({ action: "clip-changed", id: "walk", patch: { fps: 30 } }))?.commit?.(5);

  for (const [basis, accepted] of [[3, false], [5, true], [undefined, true]] as const) {
    const removal = networkCommand({ action: "clip-removed", id: "walk" }, { clientId: "B", basis });
    assert.equal(live.arbitrate(removal) !== null, accepted, `basis ${basis}`);
  }
});

test("the protocol bounds ticks, lengths and paths, and refuses unknown patch fields", () => {
  const parser = new MessageParser(animationCommandProtocol);
  const patched = { action: "clip-changed", id: "walk" };
  const cases: [command: object, valid: boolean][] = [
    [keySet("arm", "scale", key(0, 1)), true],
    [keySet("arm", "scale", key(-1, 1)), false],
    [keySet("arm", "scale", key(0.5, 1)), false],
    [keySet("", "scale", key(0, 1)), false],
    [{ ...patched, patch: { length: 1 } }, true],
    [{ ...patched, patch: { length: 0 } }, false],
    [{ ...patched, patch: { tracks: [] } }, false],
    [{ action: "track-renamed", clipId: "walk", path: "arm", to: "" }, false]
  ];

  for (const [command, valid] of cases) {
    const message = { ...command, clientId: "A", seq: 1, timestamp: 1 };
    assert.equal(parser.parse(message).ok, valid, JSON.stringify(command));
  }
});
