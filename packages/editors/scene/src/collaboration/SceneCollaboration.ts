// Import Third-party Dependencies
import { PeerFrustums } from "@jolly-pixel/editor.host/viewport";
import type * as THREE from "three";
import type {
  Systems
} from "@jolly-pixel/ecs";
import type {
  CameraPose
} from "@jolly-pixel/backend.three";
import {
  SCENE_SELECTION_PRESENCE_KEY,
  type SceneDocument,
  type SceneRoom
} from "@jolly-pixel/asset.scene/client";
import { decodeString } from "@jolly-pixel/network/client";
import {
  PeerMarkTracker,
  PeerRoster,
  VisibleRoom
} from "@jolly-pixel/ui/network";

// Import Internal Dependencies
import type { GizmoSettings } from "../features/viewport/transform/GizmoSettings.ts";
import type { PresenceStore } from "../state/PresenceStore.ts";
import type { SelectionStore } from "../state/SelectionStore.ts";
import { mirrorView } from "./mirrorView.ts";

export interface SceneCollaborationOptions {
  room: SceneRoom;
  document: Pick<SceneDocument, "subscribe">;
  world: Systems.World;
  camera: THREE.PerspectiveCamera;
  teleport: (pose: CameraPose) => void;
  selection: SelectionStore;
  presence: PresenceStore;
  gizmo: GizmoSettings;
}

export class SceneCollaboration {
  #roster: PeerRoster;
  #shown: VisibleRoom;
  #selections: PeerMarkTracker<string>;
  #frustums: PeerFrustums;
  #releaseView: () => void;

  constructor(
    options: SceneCollaborationOptions
  ) {
    const { room, selection, presence, gizmo } = options;

    this.#roster = new PeerRoster({
      room,
      publish: (peers) => {
        presence.peers = peers;
      }
    });
    this.#shown = new VisibleRoom(room);
    this.#selections = new PeerMarkTracker({
      room: this.#shown,
      presenceKey: SCENE_SELECTION_PRESENCE_KEY,
      decode: decodeString,
      local: {
        read: () => selection.primary,
        subscribe: (listener) => selection.subscribe("change", listener)
      },
      publish: (marks) => {
        presence.selections = marks;
      }
    });
    this.#frustums = options.world
      .createActor("peer-frustums")
      .addComponentAndGet(PeerFrustums, {
        room,
        camera: options.camera,
        teleport: options.teleport
      });
    this.#releaseView = mirrorView({
      room,
      document: options.document,
      gizmo,
      selection
    });
  }

  teleportTo(
    clientId: string
  ): void {
    this.#frustums.teleportTo(clientId);
  }

  dispose(): void {
    this.#releaseView();
    this.#selections.dispose();
    this.#shown.dispose();
    this.#roster.dispose();
  }
}
