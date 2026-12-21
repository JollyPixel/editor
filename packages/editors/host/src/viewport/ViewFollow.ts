// Import Third-party Dependencies
import type { Room } from "@jolly-pixel/network/client";
import type { PeerFrustumPose } from "@jolly-pixel/three/network";

// Import Internal Dependencies
import { CameraChase } from "./CameraChase.ts";
import { PeerPointer } from "./PeerPointer.ts";
import { FollowedPeer } from "../shell/FollowedPeer.ts";
import { PeerFollow } from "../shell/PeerFollow.ts";
import { PeerWatchers } from "../shell/PeerWatchers.ts";

export interface ViewFollowOptions {
  room: Room;
  surface: HTMLElement;
  teleport: (pose: PeerFrustumPose) => void;
  onChange: () => void;
  poseKey: string;
  follow?: PeerFollow;
}

export class ViewFollow {
  #teleport: (pose: PeerFrustumPose) => void;
  #onChange: (() => void) | null = null;
  #followed: FollowedPeer;
  #watchers: PeerWatchers;
  #pointer: PeerPointer;
  #chase = new CameraChase();
  #releaseMirror: () => void;
  #following = new AbortController();

  constructor(
    options: ViewFollowOptions
  ) {
    const { room, surface, follow = PeerFollow.page } = options;
    const { signal } = this.#following;
    this.#teleport = options.teleport;
    this.#followed = new FollowedPeer(room, {
      follow,
      publishing: options.poseKey
    });
    this.#watchers = new PeerWatchers(room, this.#followed);
    this.#pointer = new PeerPointer({
      room,
      surface,
      followed: this.#followed,
      watchers: this.#watchers
    });
    this.#followed.watch(() => {
      this.#chase.release();
      this.#onChange?.();
    }, signal);
    this.#watchers.watch(() => this.#onChange?.(), signal);
    this.#releaseMirror = follow.mirror();
    this.#onChange = options.onChange;
  }

  get clientId(): string | null {
    return this.#followed.clientId;
  }

  watchers(): Map<string, string[]> {
    return this.#watchers.byWatched();
  }

  chase(
    pose: PeerFrustumPose | undefined,
    deltaSeconds: number
  ): boolean {
    if (pose !== undefined) {
      this.#chase.aim(pose);
    }

    const next = this.#chase.step(deltaSeconds);
    if (next !== null) {
      this.#teleport(next);
    }

    return this.#chase.moving;
  }

  dispose(): void {
    this.#onChange = null;
    this.#releaseMirror();
    this.#following.abort();
    this.#pointer.dispose();
    this.#watchers.dispose();
    this.#followed.dispose();
  }
}
