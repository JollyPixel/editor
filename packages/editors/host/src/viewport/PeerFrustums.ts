// Import Third-party Dependencies
import type * as THREE from "three";
import {
  Actor,
  ActorComponent
} from "@jolly-pixel/ecs";
import type { Room } from "@jolly-pixel/network/client";
import {
  PeerFrustumSync,
  type PeerFrustumPose
} from "@jolly-pixel/three/network";
import { peerProfileColor } from "@jolly-pixel/ui/network";

// Import Internal Dependencies
import { CameraChase } from "./CameraChase.ts";
import { EditorVisibility } from "./EditorVisibility.ts";
import { PeerPointer } from "./PeerPointer.ts";
import { FollowedPeer } from "../shell/FollowedPeer.ts";
import { PeerFollow } from "../shell/PeerFollow.ts";
import { PeerWatchers } from "../shell/PeerWatchers.ts";

// CONSTANTS
const kHideWithin = 1.5;
const kFadeWithin = 5;

export interface PeerFrustumsOptions {
  room: Room;
  camera: THREE.PerspectiveCamera;
  teleport: (pose: PeerFrustumPose) => void;
  visibility?: EditorVisibility;
  follow?: PeerFollow;
}

export class PeerFrustums extends ActorComponent {
  #sync: PeerFrustumSync;
  #room: Room;
  #camera: THREE.PerspectiveCamera;
  #visibility: EditorVisibility;
  #follow: PeerFollow;
  #teleport: (pose: PeerFrustumPose) => void;
  #followedClient: string | null = null;
  #shown = true;
  #chase = new CameraChase();

  constructor(
    actor: Actor,
    options: PeerFrustumsOptions
  ) {
    super({
      actor,
      typeName: "PeerFrustums"
    });

    this.#room = options.room;
    this.#camera = options.camera;
    this.#teleport = options.teleport;
    this.#visibility = options.visibility ?? EditorVisibility.page;
    this.#follow = options.follow ?? PeerFollow.page;
    this.#sync = new PeerFrustumSync({
      room: options.room,
      parent: this.actor.world.sceneManager.graph.scene,
      color: peerProfileColor,
      hideWithin: kHideWithin,
      fadeWithin: kFadeWithin,
      frustum: {
        showNameBox: true
      },
      requestFrame: () => this.actor.world.invalidate()
    });
  }

  awake(): void {
    this.#sync.attach(this.#camera);

    const watching = new AbortController();
    this.#visibility.watch((visible) => {
      this.#shown = visible;
      this.#share();
    }, watching.signal);
    const followed = new FollowedPeer(this.#room, this.#follow);
    followed.watch((clientId) => {
      this.#followedClient = clientId;
      this.#sync.concealedPeer = clientId;
      this.#share();
      this.#chase.release();
      this.#invalidate();
    }, watching.signal);
    const watchers = new PeerWatchers(this.#room, followed);
    watchers.watch(() => {
      this.#sync.showWatchers(watchers.byWatched());
    }, watching.signal);
    const pointer = new PeerPointer({
      room: this.#room,
      surface: this.actor.world.renderer.canvas,
      followed,
      watchers
    });
    this.#room.on("sync", this.#invalidate);
    this.#room.on("peer-joined", this.#invalidate);
    this.#follow.mirrors = true;
    this.addTeardown(() => {
      this.#follow.mirrors = false;
      watching.abort();
      pointer.dispose();
      watchers.dispose();
      followed.dispose();
      this.#room.off("sync", this.#invalidate);
      this.#room.off("peer-joined", this.#invalidate);
    });
  }

  get worldScale(): number {
    return this.#sync.worldScale;
  }

  set worldScale(
    value: number
  ) {
    this.#sync.worldScale = value;
  }

  teleportTo(
    clientId: string
  ): void {
    const pose = this.#sync.peerPose(clientId);
    if (pose !== undefined) {
      this.#teleport(pose);
    }
  }

  update(
    deltaTime: number
  ): void {
    this.#sync.update();
    if (this.#followedClient === null) {
      return;
    }

    const pose = this.#sync.peerPose(this.#followedClient);
    if (pose !== undefined) {
      this.#chase.aim(pose);
    }

    const next = this.#chase.step(deltaTime);
    if (next !== null) {
      this.#teleport(next);
    }
    if (this.#chase.moving) {
      this.#invalidate();
    }
  }

  override destroy(): void {
    this.#sync.destroy();
    super.destroy();
  }

  #share(): void {
    this.#sync.sharing = this.#shown && this.#followedClient === null;
  }

  readonly #invalidate = (): void => {
    this.actor.world.invalidate();
  };
}
