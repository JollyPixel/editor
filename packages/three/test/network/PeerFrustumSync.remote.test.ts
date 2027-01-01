// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import * as THREE from "three";
import type { PeerMetadata } from "@jolly-pixel/network/client";

// Import Internal Dependencies
import { FakeRoom } from "../fixtures/room.ts";
import { strokes } from "../fixtures/lines.ts";
import { watchDisposal } from "../fixtures/disposal.ts";
import { PeerFrustum } from "#src/index.ts";
import { PeerFrustumSync } from "#src/network/index.ts";
import {
  findFrustums,
  joinPeer,
  pose,
  setup
} from "./helpers.ts";

describe("remote peers", () => {
  test("creates a frustum for a peer already known at construction", () => {
    const room = new FakeRoom();
    const parent = new THREE.Object3D();
    room.seedPeer("alice", { presence: { frustum: pose(3) } });

    new PeerFrustumSync({ room, parent });

    const [frustum] = findFrustums(parent);
    assert.equal(findFrustums(parent).length, 1);
    assert.equal(frustum.visible, true);
    assert.equal(frustum.position.x, 3);
  });

  test("picks up peers landed by the join snapshot on \"sync\"", () => {
    const { room, parent, sync } = setup();
    room.admit();
    sync.attach(new THREE.Object3D());
    assert.equal(findFrustums(parent).length, 0);

    joinPeer(room, "alice", { frustum: pose(1) });

    assert.equal(findFrustums(parent).length, 1);
  });

  test("draws only the peers it shows, and reads the answer again on demand", () => {
    let hidden = "bob";
    const { room, parent, sync } = setup({
      shows: (clientId) => clientId !== hidden
    });
    joinPeer(room, "alice", { frustum: pose(10) });
    joinPeer(room, "bob", { frustum: pose(20) });
    sync.attach(new THREE.Object3D());
    sync.update();
    assert.deepEqual(findFrustums(parent).map(({ visible }) => visible), [true, false]);

    hidden = "alice";
    sync.refreshVisibility();

    assert.deepEqual(findFrustums(parent).map(({ visible }) => visible), [false, true]);
    assert.deepEqual(sync.peerPose("alice"), pose(10));
  });

  test("applies pose patches from \"peer-presence\"", () => {
    const { room, parent, sync } = setup();
    joinPeer(room, "alice", { frustum: pose(0) });
    sync.attach(new THREE.Object3D());

    room.emitPresence("alice", {
      frustum: {
        position: { x: 1, y: 2, z: 3 },
        quaternion: { x: 0, y: 1, z: 0, w: 0 }
      }
    });

    const [frustum] = findFrustums(parent);
    assert.equal(findFrustums(parent).length, 1);
    assert.deepEqual(frustum.position.toArray(), [1, 2, 3]);
    assert.deepEqual(frustum.quaternion.toArray(), [0, 1, 0, 0]);
  });

  test("keeps the pose when a patch carries no pose key", () => {
    const { room, sync } = setup();
    joinPeer(room, "alice", { frustum: pose(1) });

    room.emitPresence("alice", { cursor: { x: 1 } });

    assert.deepEqual(sync.peerPose("alice"), pose(1));
  });

  test("hides a tracked peer whose pose becomes invalid", () => {
    const { room, parent, sync } = setup();
    joinPeer(room, "alice", { frustum: pose(1) });
    sync.attach(new THREE.Object3D());

    room.emitPresence("alice", { frustum: null });

    const [frustum] = findFrustums(parent);
    assert.equal(frustum.visible, false);
  });

  test("removes and disposes a peer on \"peer-left\"", () => {
    const { room, parent, sync } = setup();
    joinPeer(room, "alice", { frustum: pose(1) });
    sync.attach(new THREE.Object3D());
    const [frustum] = findFrustums(parent);
    const [stroke] = strokes(frustum);
    const disposals = watchDisposal(stroke.geometry, stroke.material);

    room.removePeer("alice");

    assert.equal(findFrustums(parent).length, 0);
    assert.equal(frustum.parent, null);
    assert.deepEqual(disposals, [1, 1]);
  });

  test("requests a frame on every remote frustum change", () => {
    let requests = 0;
    const { room } = setup({
      requestFrame: () => {
        requests++;
      }
    });

    joinPeer(room, "alice", { frustum: pose(1) });
    assert.equal(requests, 1);

    room.emitPresence("alice", { frustum: pose(2) });
    assert.equal(requests, 2);

    room.removePeer("alice");
    assert.equal(requests, 3);
  });

  test("reads back a copy of the last pose applied to a peer", () => {
    const { room, sync } = setup();
    const latest = {
      position: { x: 4, y: 5, z: 6 },
      quaternion: { x: 0, y: 1, z: 0, w: 0 }
    };
    joinPeer(room, "alice", { frustum: pose(1) });
    sync.attach(new THREE.Object3D());

    room.emitPresence("alice", { frustum: structuredClone(latest) });
    const first = sync.peerPose("alice");
    assert.ok(first);
    assert.deepEqual(first, latest);

    (first.position as { x: number; }).x = 99;
    assert.deepEqual(sync.peerPose("alice"), latest);
  });

  test("has no pose for an unknown peer", () => {
    const { sync } = setup();
    sync.attach(new THREE.Object3D());

    assert.equal(sync.peerPose("alice"), undefined);
  });

  test("drops the pose when it becomes invalid or the peer leaves", () => {
    const { room, sync } = setup();
    room.seedPeer("alice", { presence: { frustum: pose(1) } });
    room.seedPeer("bob", { presence: { frustum: pose(2) } });
    room.admit();
    sync.attach(new THREE.Object3D());

    room.emitPresence("alice", { frustum: null });
    room.removePeer("bob");

    assert.equal(sync.peerPose("alice"), undefined);
    assert.equal(sync.peerPose("bob"), undefined);
  });

  test("reads the display name from the peer identity", () => {
    const { room, parent, sync } = setup();
    joinPeer(room, "alice", { frustum: pose(1) }, { username: "Alice" });

    sync.attach(new THREE.Object3D());

    assert.equal(findFrustums(parent)[0].displayName, "Alice");
  });
});

describe("presence key", () => {
  test("publishes and reads poses under a custom key", () => {
    const { room, parent, sync } = setup({ presenceKey: "camera" });
    joinPeer(room, "alice", { camera: pose(4) });

    sync.attach(new THREE.Object3D());
    sync.update();

    assert.equal(findFrustums(parent)[0].position.x, 4);
    assert.deepEqual(Object.keys(room.presencePatches[0]), ["camera"]);
  });
});

describe("colors", () => {
  test("resolves a color once per peer, then only on refreshColors()", () => {
    const colors = ["#111111", "#222222"];
    let calls = 0;
    const { room, parent, sync } = setup({
      color: () => colors[Math.min(calls++, colors.length - 1)]
    });
    joinPeer(room, "alice", { frustum: pose(1) });
    sync.attach(new THREE.Object3D());

    const [frustum] = findFrustums(parent);
    assert.equal(frustum.color, "#111111");

    sync.update();
    assert.equal(frustum.color, "#111111");

    sync.refreshColors();
    assert.equal(frustum.color, "#222222");
  });

  test("passes the peer identity to color", () => {
    const seen: PeerMetadata[] = [];
    const { room, sync } = setup({
      color: (_clientId, identity) => {
        seen.push(identity);

        return "#333333";
      }
    });
    joinPeer(room, "alice", { frustum: pose(1) }, { username: "Alice" });

    sync.attach(new THREE.Object3D());

    assert.deepEqual(seen, [{ username: "Alice" }]);
  });

  test("falls back to the PeerFrustum default without a color option", () => {
    const { room, parent, sync } = setup();
    joinPeer(room, "alice", { frustum: pose(1) });
    sync.attach(new THREE.Object3D());

    const [frustum] = findFrustums(parent);
    assert.equal(
      frustum.color,
      PeerFrustum.Defaults.color
    );
  });

  test("gives every peer frustum.color, and refreshColors() keeps it", () => {
    const { room, parent, sync } = setup({
      frustum: { color: "#abcdef" }
    });
    room.seedPeer("alice", { presence: { frustum: pose(1) } });
    room.seedPeer("bob", { presence: { frustum: pose(2) } });
    room.admit();
    sync.attach(new THREE.Object3D());

    const frustums = findFrustums(parent);
    assert.deepEqual(
      frustums.map((frustum) => frustum.color),
      ["#abcdef", "#abcdef"]
    );

    sync.refreshColors();
    assert.deepEqual(
      frustums.map((frustum) => frustum.color),
      ["#abcdef", "#abcdef"]
    );
  });

  test("lets the color callback override frustum.color", () => {
    const { room, parent, sync } = setup({
      frustum: { color: "#abcdef" },
      color: () => "#123456"
    });
    joinPeer(room, "alice", { frustum: pose(1) });
    sync.attach(new THREE.Object3D());

    const [frustum] = findFrustums(parent);
    assert.equal(frustum.color, "#123456");
  });

  test("marks a frustum with the colors of the peers watching it", () => {
    const { room, parent, sync } = setup({
      color: (clientId) => (clientId === "bob" ? "#00ff00" : "#123456")
    });
    joinPeer(room, "alice", { frustum: pose(1) });
    joinPeer(room, "bob", {});
    sync.attach(new THREE.Object3D());

    sync.showWatchers(new Map([["alice", ["bob"]]]));
    const [frustum] = findFrustums(parent);
    const watched = frustum.watcherColors;
    sync.showWatchers(new Map());

    assert.deepEqual(watched, ["#00ff00"]);
    assert.deepEqual(frustum.watcherColors, []);
  });
});
