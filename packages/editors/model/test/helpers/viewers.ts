// Import Node.js Dependencies
import type { TestContext } from "node:test";

// Import Third-party Dependencies
import { FakeNetwork } from "@jolly-pixel/network/testing";
import * as THREE from "three/webgpu";

// Import Internal Dependencies
import { ModelCollaboration } from "#src/collaboration/ModelCollaboration.ts";
import { AnimationPlayer } from "#src/player/AnimationPlayer.ts";

export type Viewer = ReturnType<typeof connect>;

export function spinClip(): THREE.AnimationClip {
  return new THREE.AnimationClip("spin", 1, [
    new THREE.NumberKeyframeTrack(".rotation[y]", [0, 1], [0, 1])
  ]);
}

export function liftClip(): THREE.AnimationClip {
  return new THREE.AnimationClip("lift", 2, [
    new THREE.NumberKeyframeTrack(".position[y]", [0, 2], [0, 2])
  ]);
}

export function loadedPlayer() {
  const root = new THREE.Object3D();
  const player = new AnimationPlayer(() => undefined);
  player.load(root, [spinClip(), liftClip()]);

  return { root, player };
}

export function rounded(
  value: number
): number {
  return Number(value.toFixed(6));
}

function connect(
  network: FakeNetwork,
  clientId: string
) {
  const room = network.connect(clientId);
  const { player } = loadedPlayer();

  return {
    room,
    player,
    collaboration: new ModelCollaboration({ room, player })
  };
}

export function watchParty(
  t: TestContext
) {
  t.mock.timers.enable({
    apis: ["Date", "setInterval"],
    now: 1_000
  });
  const network = new FakeNetwork();
  const alice = connect(network, "alice");
  const bob = connect(network, "bob");
  t.after(() => {
    alice.collaboration.dispose();
    bob.collaboration.dispose();
  });

  return {
    alice,
    bob,
    advance(milliseconds: number): void {
      alice.player.update(milliseconds / 1000);
      bob.player.update(milliseconds / 1000);
      t.mock.timers.tick(milliseconds);
    }
  };
}
