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
import {
  peerProfileColor,
  PeerFollow,
  PeopleFilter
} from "@jolly-pixel/ui/network";

// Import Internal Dependencies
import { EditorVisibility } from "./EditorVisibility.ts";
import { ViewFollow } from "./ViewFollow.ts";
import { AwaitedArrival } from "../shell/AwaitedArrival.ts";

// CONSTANTS
const kPoseKey = "frustum";
const kHideWithin = 1.5;
const kFadeWithin = 5;
const kPosePatienceMs = 5_000;

export interface PeerFrustumsOptions {
  room: Room;
  camera: THREE.PerspectiveCamera;
  teleport: (pose: PeerFrustumPose) => void;
  visibility?: EditorVisibility;
  follow?: PeerFollow;
  people?: PeopleFilter;
}

export class PeerFrustums extends ActorComponent {
  #sync: PeerFrustumSync;
  #room: Room;
  #camera: THREE.PerspectiveCamera;
  #visibility: EditorVisibility;
  #follow: PeerFollow;
  #people: PeopleFilter;
  #teleport: (pose: PeerFrustumPose) => void;
  #view: ViewFollow | null = null;
  #awaited = new AwaitedArrival(kPosePatienceMs);
  #shown = true;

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
    this.#people = options.people ?? PeopleFilter.page;
    this.#sync = new PeerFrustumSync({
      room: options.room,
      presenceKey: kPoseKey,
      parent: this.actor.world.sceneManager.graph.scene,
      color: peerProfileColor,
      shows: (clientId, profile) => clientId !== this.#view?.clientId &&
        this.#people.shows({
          visitor: profile.visitor === true
        }),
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
    this.#people.watch(() => this.#sync.refreshVisibility(), watching.signal);
    const view = new ViewFollow({
      room: this.#room,
      surface: this.actor.world.renderer.canvas,
      teleport: this.#teleport,
      poseKey: kPoseKey,
      follow: this.#follow,
      onChange: this.#onFollowChange
    });
    this.#view = view;
    this.#onFollowChange();
    this.#room.on("sync", this.#invalidate);
    this.#room.on("peer-joined", this.#invalidate);
    this.addTeardown(() => {
      this.#view = null;
      watching.abort();
      view.dispose();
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
    if (pose === undefined) {
      this.#awaited.await(clientId);
    }
    else {
      this.#awaited.forget();
      this.#teleport(pose);
    }
  }

  update(
    deltaTime: number
  ): void {
    this.#sync.update();
    const awaited = this.#awaited.arrival((peerId) => this.#sync.peerPose(peerId));
    if (awaited !== null) {
      this.#teleport(awaited);
    }
    const view = this.#view;
    const clientId = view?.clientId ?? null;
    if (
      view !== null &&
      clientId !== null &&
      view.chase(this.#sync.peerPose(clientId), deltaTime)
    ) {
      this.#invalidate();
    }
  }

  protected override onDestroy(): void {
    this.#sync.destroy();
  }

  #share(): void {
    this.#sync.sharing = this.#shown && (this.#view?.clientId ?? null) === null;
  }

  readonly #onFollowChange = (): void => {
    const view = this.#view;
    if (view === null) {
      return;
    }

    this.#sync.refreshVisibility();
    this.#sync.showWatchers(view.watchers());
    this.#share();
    this.#invalidate();
  };

  readonly #invalidate = (): void => {
    this.actor.world.invalidate();
  };
}
