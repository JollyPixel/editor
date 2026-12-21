// Import Third-party Dependencies
import { PeerMirror } from "@jolly-pixel/editor.host";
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
  type SceneRoom
} from "@jolly-pixel/asset.scene/client";
import { decodeString } from "@jolly-pixel/network/client";
import {
  PeerMarkTracker,
  PeerRoster
} from "@jolly-pixel/ui/network";

// Import Internal Dependencies
import type { GizmoSettings } from "../features/viewport/transform/GizmoSettings.ts";
import type { PresenceStore } from "../state/PresenceStore.ts";
import type { SelectionStore } from "../state/SelectionStore.ts";
import {
  decodeSceneView,
  type SceneViewState
} from "./SceneViewState.ts";

export interface SceneCollaborationOptions {
  room: SceneRoom;
  world: Systems.World;
  camera: THREE.PerspectiveCamera;
  teleport: (pose: CameraPose) => void;
  selection: SelectionStore;
  presence: PresenceStore;
  gizmo: GizmoSettings;
}

export class SceneCollaboration {
  #roster: PeerRoster;
  #selections: PeerMarkTracker<string>;
  #frustums: PeerFrustums;
  #view: PeerMirror<SceneViewState>;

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
    this.#selections = new PeerMarkTracker({
      room,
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
    this.#view = new PeerMirror<SceneViewState>({
      room,
      decode: decodeSceneView,
      local: {
        read: () => {
          return {
            mode: gizmo.mode,
            space: gizmo.space,
            selected: selection.ids,
            focused: selection.focused
          };
        },
        subscribe: (listener) => {
          const unsubscribeGizmo = gizmo.subscribe("change", listener);
          const unsubscribeSelection = selection.subscribe("change", listener);

          return () => {
            unsubscribeGizmo();
            unsubscribeSelection();
          };
        }
      },
      adopt: (view) => {
        gizmo.mode = view.mode;
        gizmo.space = view.space;
        selection.show(view.selected, view.focused);
      },
      release: (own) => {
        gizmo.mode = own.mode;
        gizmo.space = own.space;
        selection.select([]);
      }
    });
  }

  teleportTo(
    clientId: string
  ): void {
    this.#frustums.teleportTo(clientId);
  }

  dispose(): void {
    this.#view.dispose();
    this.#selections.dispose();
    this.#roster.dispose();
  }
}
