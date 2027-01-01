// Import Third-party Dependencies
import {
  PeerFrustums,
  type PeerFrustumsOptions
} from "@jolly-pixel/editor.host/viewport";
import type * as THREE from "three";
import type { Systems } from "@jolly-pixel/ecs";
import {
  PeerRoster,
  RoomFieldLocks,
  VisibleRoom
} from "@jolly-pixel/ui/network";
import type {
  ModelDocument,
  VoxelModelRoom
} from "@jolly-pixel/asset.voxel-model/client";

// Import Internal Dependencies
import type { ModelBlocks } from "../scene/index.ts";
import type {
  BlockSelectionStore,
  MaterialFocusStore,
  MaterialPreviews,
  PresenceStore
} from "../state/index.ts";
import { BlockMarkPresence } from "../features/selection/collaboration/BlockMarkPresence.ts";
import { MaterialEditPresence } from "../features/material/collaboration/MaterialEditPresence.ts";
import { MaterialLiveSync } from "../features/material/collaboration/MaterialLiveSync.ts";
import {
  TransformLiveSync,
  type LiveView
} from "../features/transform/collaboration/TransformLiveSync.ts";
import { TransformLock } from "../features/transform/collaboration/TransformLock.ts";
import {
  AnimatePresence,
  type AnimatePresenceOptions
} from "../features/animation/collaboration/AnimatePresence.ts";

export interface AnimateCollaboration extends Pick<AnimatePresenceOptions, "session" | "keyEditor"> {
  liveView: LiveView;
}

export interface ModelCollaborationOptions {
  room: VoxelModelRoom;
  document: ModelDocument;
  blocks: ModelBlocks;
  selection: BlockSelectionStore;
  materialFocus: MaterialFocusStore;
  previews: MaterialPreviews;
  presence: PresenceStore;
  animate: AnimateCollaboration;
  world: Systems.World;
  camera: THREE.PerspectiveCamera;
  teleport: PeerFrustumsOptions["teleport"];
}

export class ModelCollaboration {
  readonly lock: TransformLock;
  readonly live: TransformLiveSync;
  readonly frustums: PeerFrustums;
  readonly fields: RoomFieldLocks;

  #roster: PeerRoster;
  #shown: VisibleRoom;
  #selections: BlockMarkPresence;
  #hovers: BlockMarkPresence;
  #materialEdits: MaterialEditPresence;
  #materialLive: MaterialLiveSync;
  #animate: AnimatePresence;

  constructor(
    options: ModelCollaborationOptions
  ) {
    const {
      room,
      blocks,
      selection,
      presence
    } = options;

    this.#roster = new PeerRoster({
      room,
      publish: (peers) => {
        presence.peers = peers;
      }
    });
    const shown = new VisibleRoom(room);
    this.#shown = shown;
    this.#selections = new BlockMarkPresence({ room: shown, selection, presence, mark: "select" });
    this.#hovers = new BlockMarkPresence({ room: shown, selection, presence, mark: "hover" });
    this.#materialEdits = new MaterialEditPresence({
      room: shown,
      focus: options.materialFocus,
      presence
    });
    this.#animate = new AnimatePresence({
      room: shown,
      session: options.animate.session,
      keyEditor: options.animate.keyEditor,
      presence
    });
    this.frustums = options.world
      .createActor("peer-frustums")
      .addComponentAndGet(PeerFrustums, {
        room,
        camera: options.camera,
        teleport: options.teleport
      });
    this.live = new TransformLiveSync({
      room,
      blocks,
      view: options.animate.liveView,
      requestFrame: () => options.world.invalidate()
    });
    this.lock = new TransformLock({ room });
    this.fields = new RoomFieldLocks(room);
    this.#materialLive = new MaterialLiveSync({
      room,
      document: options.document,
      previews: options.previews
    });
  }

  dispose(): void {
    this.#roster.dispose();
    this.#selections.dispose();
    this.#hovers.dispose();
    this.#materialEdits.dispose();
    this.#animate.dispose();
    this.#shown.dispose();
    this.live.dispose();
    this.lock.dispose();
    this.fields.dispose();
    this.#materialLive.dispose();
  }
}
