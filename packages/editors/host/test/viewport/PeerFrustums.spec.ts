// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";
import { Systems } from "@jolly-pixel/ecs";
import {
  ThreeSceneGraph
} from "@jolly-pixel/backend.three";
import { FakeRoom } from "@jolly-pixel/network/testing";

// Import Internal Dependencies
import { PeerFrustums } from "#src/viewport/PeerFrustums.ts";
import { EditorVisibility } from "#src/viewport/EditorVisibility.ts";

interface FrustumsHarness {
  room: FakeRoom;
  frustums: PeerFrustums;
  invalidations(): number;
}

function visibleEditor(): EditorVisibility {
  return new EditorVisibility(Object.assign(new EventTarget(), {
    visibilityState: "visible" as const
  }));
}

function createFrustums(
  visibility = visibleEditor()
): FrustumsHarness {
  const room = new FakeRoom({ id: "voxel-map:test" });
  let invalidations = 0;

  const world = new Systems.HeadlessWorld({
    graph: new ThreeSceneGraph()
  });
  world.on("invalidate", () => {
    invalidations++;
  });
  const frustums = new PeerFrustums(world.createActor("peers"), {
    room,
    camera: new THREE.PerspectiveCamera(),
    teleport: () => undefined,
    visibility
  });
  frustums.awake();

  return {
    room,
    frustums,
    invalidations: () => invalidations
  };
}

function joinPeer(
  room: FakeRoom,
  clientId: string
): void {
  room.peers.set(clientId, {
    clientId,
    role: "editor",
    profile: {},
    presence: {}
  });
  room.emit("peer-joined", { clientId });
}

describe("PeerFrustums", () => {
  test("wakes the world when a peer joins", () => {
    const { room, invalidations } = createFrustums();
    const before = invalidations();

    joinPeer(room, "peer-a");

    assert.equal(invalidations(), before + 1);
  });

  test("withdraws the local frustum while the editor is hidden", () => {
    const visibility = visibleEditor();
    const { room, frustums } = createFrustums(visibility);
    frustums.update();

    visibility.shown = false;
    frustums.update();
    visibility.shown = true;

    const shared = room.presencePatches.map((patch) => patch.frustum !== null);
    assert.deepEqual(shared, [true, false, true]);
  });

  test("releases its listeners once destroyed", () => {
    const { room, frustums, invalidations } = createFrustums();
    frustums.destroy();
    const before = invalidations();

    joinPeer(room, "peer-a");

    assert.equal(invalidations(), before);
  });
});
