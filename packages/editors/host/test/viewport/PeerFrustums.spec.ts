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
import type { PeerMetadata } from "@jolly-pixel/network/client";
import { PeerFrustum } from "@jolly-pixel/three";

// Import Internal Dependencies
import { PeerFrustums } from "#src/viewport/PeerFrustums.ts";
import { EditorVisibility } from "#src/viewport/EditorVisibility.ts";
import { PeerFollow } from "#src/shell/PeerFollow.ts";

interface FrustumsHarness {
  room: FakeRoom;
  frustums: PeerFrustums;
  scene: THREE.Object3D;
  invalidations(): number;
}

function visibleEditor(): EditorVisibility {
  return new EditorVisibility(Object.assign(new EventTarget(), {
    visibilityState: "visible" as const
  }));
}

function createFrustums(
  visibility = visibleEditor(),
  follow = new PeerFollow()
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
    visibility,
    follow
  });
  frustums.awake();

  return {
    room,
    frustums,
    scene: world.sceneManager.graph.scene,
    invalidations: () => invalidations
  };
}

function joinPeer(
  room: FakeRoom,
  clientId: string,
  presence: PeerMetadata = {}
): void {
  room.peers.set(clientId, {
    clientId,
    role: "editor",
    profile: {},
    presence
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
    frustums.update(0);

    visibility.shown = false;
    frustums.update(0);
    visibility.shown = true;

    const shared = room.presencePatches.map((patch) => patch.frustum !== null);
    assert.deepEqual(shared, [true, false, true]);
  });

  test("withdraws the local frustum while it follows someone in the room", () => {
    const follow = new PeerFollow();
    const { room, frustums } = createFrustums(visibleEditor(), follow);
    frustums.update(0);

    follow.personId = "peer-a";
    frustums.update(0);
    const absent = room.presencePatches.length;
    joinPeer(room, "peer-a");
    frustums.update(0);
    follow.personId = null;

    const shared = room.presencePatches
      .filter((patch) => "frustum" in patch)
      .map((patch) => patch.frustum !== null);
    const watching = room.presencePatches.flatMap(
      (patch) => ("watching" in patch ? [patch.watching] : [])
    );
    assert.deepEqual([absent, shared], [1, [true, false, true]]);
    assert.deepEqual(watching, ["peer-a", null]);
  });

  test("hides the frustum of the person it follows until the follow ends", (context) => {
    const measured = { width: 0 };
    const blankContext = new Proxy({}, {
      get: () => () => measured
    });
    context.mock.method(
      HTMLCanvasElement.prototype,
      "getContext",
      () => blankContext
    );
    const follow = new PeerFollow();
    const { room, frustums, scene } = createFrustums(visibleEditor(), follow);
    joinPeer(room, "peer-a", {
      frustum: {
        position: { x: 50, y: 0, z: 0 },
        quaternion: { x: 0, y: 0, z: 0, w: 1 }
      }
    });
    frustums.update(0);
    const peerFrustum = scene.children.find(
      (child) => child instanceof PeerFrustum
    );
    assert.ok(peerFrustum);
    const before = peerFrustum.visible;

    follow.personId = "peer-a";
    frustums.update(0);
    const following = peerFrustum.visible;
    follow.personId = null;
    frustums.update(0);

    assert.deepEqual(
      [before, following, peerFrustum.visible],
      [true, false, true]
    );
  });

  test("follows the connection of the person that shares a camera, not their other ones", (context) => {
    const measured = { width: 0 };
    const blankContext = new Proxy({}, {
      get: () => () => measured
    });
    context.mock.method(
      HTMLCanvasElement.prototype,
      "getContext",
      () => blankContext
    );
    const follow = new PeerFollow();
    const room = new FakeRoom({ id: "voxel-map:test" });
    const world = new Systems.HeadlessWorld({
      graph: new ThreeSceneGraph()
    });
    const landed: number[] = [];
    const frustums = new PeerFrustums(world.createActor("peers"), {
      room,
      camera: new THREE.PerspectiveCamera(),
      teleport: (pose) => landed.push(pose.position.x),
      visibility: visibleEditor(),
      follow
    });
    frustums.awake();
    for (const clientId of ["scene-tab", "map-tab"]) {
      room.peers.set(clientId, {
        clientId,
        role: "editor",
        profile: { username: "Ada", peerId: "ada" },
        presence: {}
      });
      room.emit("peer-joined", { clientId });
    }

    follow.personId = "ada";
    frustums.update(0);
    room.patchPeerPresence("map-tab", {
      frustum: {
        position: { x: 50, y: 0, z: 0 },
        quaternion: { x: 0, y: 0, z: 0, w: 1 }
      }
    });
    frustums.update(0);

    assert.deepEqual(landed, [50]);
  });

  test("tells the page it mirrors a view while it is awake", () => {
    const follow = new PeerFollow();
    const world = new Systems.HeadlessWorld({
      graph: new ThreeSceneGraph()
    });
    const frustums = new PeerFrustums(world.createActor("peers"), {
      room: new FakeRoom({ id: "voxel-map:test" }),
      camera: new THREE.PerspectiveCamera(),
      teleport: () => undefined,
      visibility: visibleEditor(),
      follow
    });

    const asleep = follow.mirrors;
    frustums.awake();
    const awake = follow.mirrors;
    frustums.destroy();

    assert.deepEqual([asleep, awake, follow.mirrors], [false, true, false]);
  });

  test("releases its listeners once destroyed", () => {
    const { room, frustums, invalidations } = createFrustums();
    frustums.destroy();
    const before = invalidations();

    joinPeer(room, "peer-a");

    assert.equal(invalidations(), before);
  });
});
