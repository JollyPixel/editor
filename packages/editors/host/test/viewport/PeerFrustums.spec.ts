// Import Node.js Dependencies
import {
  describe,
  test,
  type TestContext
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";
import { Systems } from "@jolly-pixel/ecs";
import { ThreeSceneGraph } from "@jolly-pixel/backend.three";
import { FakeRoom } from "@jolly-pixel/network/testing";
import { PeerFrustum } from "@jolly-pixel/three";
import {
  PeerFollow,
  PeopleFilter
} from "@jolly-pixel/ui/network";

// Import Internal Dependencies
import { PeerFrustums } from "#src/viewport/PeerFrustums.ts";
import { EditorVisibility } from "#src/viewport/EditorVisibility.ts";
import { FakePage } from "../helpers/viewport/fakePage.ts";

// CONSTANTS
const kPose = {
  position: { x: 50, y: 0, z: 0 },
  quaternion: { x: 0, y: 0, z: 0, w: 1 }
};

function setup() {
  const room = new FakeRoom({ id: "voxel-map:test" });
  const visibility = new EditorVisibility(new FakePage());
  const follow = new PeerFollow();
  const people = new PeopleFilter();
  const landed: number[] = [];
  const world = new Systems.HeadlessWorld({
    graph: new ThreeSceneGraph()
  });
  let invalidations = 0;
  world.on("invalidate", () => invalidations++);

  return {
    room,
    visibility,
    follow,
    people,
    landed,
    scene: world.sceneManager.graph.scene,
    invalidations: () => invalidations,
    shared: () => room.presencePatches
      .filter((patch) => "frustum" in patch)
      .map((patch) => patch.frustum !== null),
    frustums: new PeerFrustums(world.createActor("peers"), {
      room,
      camera: new THREE.PerspectiveCamera(),
      teleport: (pose) => landed.push(pose.position.x),
      visibility,
      follow,
      people
    })
  };
}

function fakeCanvasText(
  context: TestContext
): void {
  const measured = { width: 0 };
  const blank = new Proxy({}, {
    get: () => () => measured
  });
  context.mock.method(HTMLCanvasElement.prototype, "getContext", () => blank);
}

describe("PeerFrustums", () => {
  test("wakes the world when a peer joins, and mirrors a view, until destroyed", () => {
    const { room, follow, frustums, invalidations } = setup();
    assert.equal(follow.mirrors, false);
    frustums.awake();
    assert.equal(follow.mirrors, true);

    const awake = invalidations();
    room.addPeer("peer-a");
    assert.equal(invalidations(), awake + 1);

    frustums.actor.removeComponent(frustums);
    frustums.actor.world.sceneManager.endFrame();
    const destroyed = invalidations();
    room.addPeer("peer-b");
    assert.equal(invalidations(), destroyed);
    assert.equal(follow.mirrors, false);
  });

  test("withdraws the local frustum while the editor is hidden", () => {
    const { visibility, frustums, shared } = setup();
    frustums.awake();
    frustums.update(0);

    visibility.shown = false;
    frustums.update(0);
    visibility.shown = true;

    assert.deepEqual(shared(), [true, false, true]);
  });

  test("withdraws the local frustum while it follows someone in the room", () => {
    const { room, follow, frustums, shared } = setup();
    frustums.awake();
    frustums.update(0);

    follow.personId = "peer-a";
    frustums.update(0);
    assert.deepEqual(shared(), [true]);
    room.addPeer("peer-a");
    frustums.update(0);
    follow.personId = null;

    assert.deepEqual(shared(), [true, false, true]);
    assert.deepEqual(
      room.presencePatches.flatMap((patch) => ("watching" in patch ? [patch.watching] : [])),
      ["peer-a", null]
    );
  });

  test("hides the frustum of the person it follows until the follow ends", (t) => {
    fakeCanvasText(t);
    const { room, follow, frustums, scene } = setup();
    frustums.awake();
    room.addPeer("peer-a", {
      presence: { frustum: kPose }
    });

    for (const [followed, visible] of [
      [null, true],
      ["peer-a", false],
      [null, true]
    ] as const) {
      follow.personId = followed;
      frustums.update(0);
      const frustum = scene.children.find((child) => child instanceof PeerFrustum);

      assert.equal(frustum?.visible, visible);
    }
  });

  test("hides a visitor's frustum as soon as visitors are hidden", (t) => {
    fakeCanvasText(t);
    const { room, people, frustums, scene, invalidations } = setup();
    frustums.awake();
    room.addPeer("guest", {
      profile: { visitor: true },
      presence: { frustum: kPose }
    });
    frustums.update(0);
    const frustum = scene.children.find((child) => child instanceof PeerFrustum);
    assert.equal(frustum?.visible, true);

    const before = invalidations();
    people.shown = "members";

    assert.equal(frustum?.visible, false);
    assert.equal(invalidations(), before + 1);
  });

  test("moves to the connection that shares a camera, once its pose arrives", (t) => {
    fakeCanvasText(t);
    for (const following of [true, false]) {
      const { room, follow, frustums, landed } = setup();
      frustums.awake();
      for (const clientId of ["scene-tab", "map-tab"]) {
        room.addPeer(clientId, {
          profile: { username: "Ada", peerId: "ada" }
        });
      }

      if (following) {
        follow.personId = "ada";
      }
      else {
        frustums.teleportTo("map-tab");
      }
      frustums.update(0);
      assert.deepEqual(landed, []);
      room.patchPeerPresence("map-tab", { frustum: kPose });
      frustums.update(0);
      assert.deepEqual(landed, [50]);

      frustums.teleportTo("map-tab");
      assert.deepEqual(landed, [50, 50]);
    }
  });
});
