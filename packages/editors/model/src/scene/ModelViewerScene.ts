// Import Third-party Dependencies
import {
  EDITOR_LENS,
  followCameraPreferences,
  PeerFrustums
} from "@jolly-pixel/editor.host/viewport";
import {
  Systems
} from "@jolly-pixel/ecs";
import {
  bindOrbitFocus,
  CameraComponent,
  OrbitFlyControls
} from "@jolly-pixel/backend.three";
import type { Room } from "@jolly-pixel/network/client";
import { Teardown } from "@jolly-pixel/utils";
import type { Preferences } from "@jolly-pixel/preferences";

// Import Internal Dependencies
import type { AnimationPlayer } from "../player/AnimationPlayer.ts";
import type { ModelPreview } from "../preview/ModelPreview.ts";
import { ModelStage } from "./ModelStage.ts";

// CONSTANTS
const kCameraPreset = {
  focusMode: "lock",
  position: { x: 3, y: 2.5, z: 4 },
  pitch: -0.4,
  yaw: 0.6,
  moveSpeed: 2,
  minMoveSpeed: 0.25,
  maxMoveSpeed: 30,
  minPivotDistance: 0.1,
  maxPivotDistance: 200,
  pivotNudgeStep: 0.25,
  pivotMarkerSize: 0.05
} as const;

export interface ModelViewerSceneOptions {
  preview: ModelPreview;
  player: AnimationPlayer;
  preferences: Preferences;
  room: Room;
}

interface ModelViewerParts {
  flyControls: OrbitFlyControls;
  frustums: PeerFrustums;
}

export class ModelViewerScene extends Systems.Scene {
  #options: ModelViewerSceneOptions;
  #teardown = new Teardown();
  #parts: ModelViewerParts | null = null;

  constructor(
    options: ModelViewerSceneOptions
  ) {
    super("model-viewer");
    this.#options = options;
  }

  teleportToPeer(
    clientId: string
  ): void {
    this.#awakened().frustums.teleportTo(clientId);
  }

  override awake(): void {
    const { world } = this;

    const environment = world.sceneManager.graph.createEnvironment(world);
    environment.apply(Systems.ENVIRONMENT_PRESETS.studio);

    const flyControls = world
      .createActor("viewer-camera")
      .addComponent(CameraComponent, EDITOR_LENS)
      .addComponentAndGet(OrbitFlyControls, kCameraPreset);
    const frustums = world
      .createActor("peer-frustums")
      .addComponentAndGet(PeerFrustums, {
        room: this.#options.room,
        camera: flyControls.camera.projection.requirePerspective(),
        teleport: (pose) => flyControls.teleport(pose)
      });
    world
      .createActor("model")
      .addComponent(ModelStage, {
        preview: this.#options.preview,
        player: this.#options.player,
        flyControls,
        frustums
      });
    this.#parts = {
      flyControls,
      frustums
    };

    const teardown = this.#teardown;
    teardown.defer(() => environment.dispose());
    teardown.defer(bindOrbitFocus(flyControls, world.input.keyboard));
    teardown.defer(followCameraPreferences(flyControls, this.#options.preferences));
  }

  override destroy(): void {
    this.#parts = null;
    this.#teardown.run();
    super.destroy();
  }

  #awakened(): ModelViewerParts {
    if (this.#parts === null) {
      throw new Error("The model viewer scene is not awake.");
    }

    return this.#parts;
  }
}
