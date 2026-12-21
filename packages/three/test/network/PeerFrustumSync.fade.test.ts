// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";

// Import Internal Dependencies
import {
  findFrustums,
  joinPeer,
  pose,
  setup
} from "./helpers.ts";

// CONSTANTS
const kFadeDistances = {
  hideWithin: 1,
  fadeWithin: 3
};

describe("proximity fade", () => {
  test("fades a peer and its label as the source approaches, and back as it leaves", () => {
    const { room, parent, sync } = setup(kFadeDistances);
    const source = new THREE.Object3D();
    joinPeer(room, "alice", { frustum: pose(10) }, { username: "Alice" });
    sync.attach(source);
    const [frustum] = findFrustums(parent);

    sync.update();
    assert.equal(frustum.opacity, 1);
    assert.equal(frustum.visible, true);

    source.position.x = 8;
    sync.update();
    assert.equal(frustum.opacity, 0.5);
    assert.equal(frustum.visible, true);
    assert.equal(frustum.label?.opacity, 0.5);

    source.position.x = 9.5;
    sync.update();
    assert.equal(frustum.opacity, 0);
    assert.equal(frustum.visible, false);

    source.position.x = 0;
    sync.update();
    assert.equal(frustum.opacity, 1);
    assert.equal(frustum.visible, true);
  });

  test("fades a pose patch landing on top of the source", () => {
    const { room, parent, sync } = setup(kFadeDistances);
    joinPeer(room, "alice", { frustum: pose(10) });
    sync.attach(new THREE.Object3D());

    room.emitPresence("alice", { frustum: pose(0.5) });

    const [frustum] = findFrustums(parent);
    assert.equal(frustum.visible, false);
  });

  test("restores full opacity on detach()", () => {
    const { room, parent, sync } = setup(kFadeDistances);
    joinPeer(room, "alice", { frustum: pose(0.5) });
    sync.attach(new THREE.Object3D());
    sync.update();

    sync.detach();

    const [frustum] = findFrustums(parent);
    assert.equal(frustum.opacity, 1);
    assert.equal(frustum.visible, true);
  });

  test("keeps a poseless peer hidden through detach()", () => {
    const { room, parent, sync } = setup(kFadeDistances);
    joinPeer(room, "alice", { frustum: pose(2) });
    sync.attach(new THREE.Object3D());
    room.emitPresence("alice", { frustum: null });

    sync.detach();

    const [frustum] = findFrustums(parent);
    assert.equal(frustum.visible, false);
  });

  test("scales the frustums and the fade distances by worldScale", () => {
    const { room, parent, sync } = setup(kFadeDistances);
    joinPeer(room, "alice", { frustum: pose(4) });
    sync.attach(new THREE.Object3D());

    sync.worldScale = 2;
    joinPeer(room, "bob", { frustum: pose(20) });

    const [alice, bob] = findFrustums(parent);
    assert.equal(alice.opacity, 0.5);
    assert.deepEqual(alice.scale.toArray(), [2, 2, 2]);
    assert.deepEqual(bob.scale.toArray(), [2, 2, 2]);
  });

  test("rejects a worldScale that is not above 0", () => {
    const { sync } = setup(kFadeDistances);

    assert.throws(() => {
      sync.worldScale = 0;
    }, RangeError);
  });

  test("keeps the concealed peer hidden at any distance", () => {
    const { room, parent, sync } = setup(kFadeDistances);
    joinPeer(room, "alice", { frustum: pose(10) });
    joinPeer(room, "bob", { frustum: pose(10) });
    sync.attach(new THREE.Object3D());

    sync.concealedPeer = "alice";
    room.emitPresence("alice", { frustum: pose(20) });
    sync.update();

    const [alice, bob] = findFrustums(parent);
    assert.deepEqual([alice.visible, bob.visible], [false, true]);
    assert.deepEqual(sync.peerPose("alice"), pose(20));
  });

  test("conceals a peer whose first pose lands later", () => {
    const { room, parent, sync } = setup(kFadeDistances);
    sync.concealedPeer = "alice";

    joinPeer(room, "alice", { frustum: pose(10) });

    assert.equal(findFrustums(parent)[0].visible, false);
  });

  test("shows a peer again once it is no longer concealed", () => {
    const { room, parent, sync } = setup(kFadeDistances);
    joinPeer(room, "alice", { frustum: pose(2) });
    sync.attach(new THREE.Object3D());
    sync.concealedPeer = "alice";

    sync.concealedPeer = null;

    const [frustum] = findFrustums(parent);
    assert.equal(frustum.visible, true);
    assert.equal(frustum.opacity, 0.5);
  });

  test("keeps the concealed peer hidden through detach()", () => {
    const { room, parent, sync } = setup(kFadeDistances);
    joinPeer(room, "alice", { frustum: pose(10) });
    sync.attach(new THREE.Object3D());
    sync.concealedPeer = "alice";

    sync.detach();

    assert.equal(findFrustums(parent)[0].visible, false);
  });

  test("never fades without the distances", () => {
    const { room, parent, sync } = setup();
    joinPeer(room, "alice", { frustum: pose(0.1) });
    sync.attach(new THREE.Object3D());

    sync.update();

    const [frustum] = findFrustums(parent);
    assert.equal(frustum.opacity, 1);
    assert.equal(frustum.visible, true);
  });
});
