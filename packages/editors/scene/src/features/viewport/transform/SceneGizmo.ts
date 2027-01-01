// Import Third-party Dependencies
import type { Preferences } from "@jolly-pixel/preferences";
import type * as THREE from "three";
import type {
  SceneDocument,
  SceneTransformPatch
} from "@jolly-pixel/asset.scene/client";
import {
  COMPACT_GIZMO_APPEARANCE,
  type TransformChangeEvent,
  TransformControls,
  type TransformEndEvent
} from "@jolly-pixel/three";

// Import Internal Dependencies
import type { ViewportFlyControls } from "../ViewportFlyControls.ts";
import type { SceneAccess } from "../../../access/SceneAccess.ts";
import type { SceneComponents } from "../../../components/SceneComponents.ts";
import type { ActorWrites } from "../../../editing/ActorWrites.ts";
import { SCENE_PREFERENCES } from "../../../preferences.ts";
import type { SceneBinding } from "../../../scene/SceneBinding.ts";
import { decomposePose } from "../../../scene/sceneTransform.ts";
import type { DraftChannel } from "../../../state/DraftTrack.ts";
import type { SelectionStore } from "../../../state/SelectionStore.ts";
import { DraftGesture } from "../DraftGesture.ts";
import { actorSnap } from "./gizmoSnap.ts";
import type {
  GizmoMode,
  GizmoSettings
} from "./GizmoSettings.ts";

// CONSTANTS
const kIdleOpacity = 0.55;
const kPatchFields: Readonly<Record<GizmoMode, keyof SceneTransformPatch>> = {
  translate: "position",
  rotate: "rotation",
  scale: "scale"
};

export interface SceneGizmoOptions {
  flyControls: Pick<ViewportFlyControls, "camera" | "enabled">;
  canvas: HTMLCanvasElement;
  scene: THREE.Object3D;
  binding: Pick<SceneBinding, "actor" | "actorEntry">;
  document: Pick<SceneDocument, "on" | "off">;
  draft: DraftChannel<SceneTransformPatch>;
  selection: SelectionStore;
  settings: GizmoSettings;
  preferences: Pick<Preferences, "values" | "watch">;
  components: Pick<SceneComponents, "actorOrigin">;
  access: Pick<SceneAccess, "subscribe">;
  writes: Pick<ActorWrites, "canTransformInViewport">;
}

export class SceneGizmo {
  #options: SceneGizmoOptions;
  #controls: TransformControls;
  #gesture: DraftGesture<SceneTransformPatch>;
  #stopPreferences: () => void;
  #stopAccess: () => void;

  #applySnap = (): void => {
    this.#controls.snap = actorSnap(this.#options, this.#target);
  };

  #applyPreferences = (): void => {
    this.#applySnap();
    this.#controls.pixelSize = this.#options.preferences
      .values(SCENE_PREFERENCES)
      .gizmoSize;
  };

  #sync = (): void => {
    const { binding, settings, writes } = this.#options;
    const id = this.#target;
    const actor = id === null ||
      !writes.canTransformInViewport(id) ?
      null :
      binding.actor(id);

    this.#applySnap();
    this.#controls.mode = settings.mode;
    this.#controls.orientation = settings.space;
    if (actor === null) {
      this.#controls.detach();
    }
    else if (this.#controls.target !== actor.node.object3D) {
      this.#controls.attach(actor.node.object3D);
    }
  };

  #onStart = (): void => {
    const id = this.#target;
    if (id !== null) {
      this.#gesture.begin(id);
    }
  };

  #onChange = (
    event: TransformChangeEvent
  ): void => {
    const field = kPatchFields[event.mode];
    this.#gesture.edit({
      [field]: decomposePose(event)[field]
    });
  };

  #onEnd = (
    event: TransformEndEvent
  ): void => {
    if (event.cancelled) {
      this.#gesture.cancel();
    }
    else {
      this.#gesture.end();
    }
  };

  constructor(
    options: SceneGizmoOptions
  ) {
    this.#options = options;
    this.#controls = new TransformControls(
      options.flyControls.camera.threeCamera,
      options.canvas,
      {
        appearance: {
          ...COMPACT_GIZMO_APPEARANCE,
          planes: false,
          viewRing: false,
          idleOpacity: kIdleOpacity,
          hideInactive: true
        }
      }
    );
    this.#gesture = new DraftGesture({
      flyControls: options.flyControls,
      document: options.document,
      channel: options.draft,
      onInterrupt: () => this.#controls.cancel()
    });
    options.scene.add(this.#controls.helper);
    this.#stopPreferences = options.preferences.watch(
      SCENE_PREFERENCES,
      this.#applyPreferences
    );
    this.#controls.addEventListener("start", this.#onStart);
    this.#controls.addEventListener("change", this.#onChange);
    this.#controls.addEventListener("end", this.#onEnd);
    options.selection.on("change", this.#sync);
    options.settings.on("change", this.#sync);
    options.document.on("change", this.#sync);
    options.document.on("reset", this.#sync);
    this.#stopAccess = options.access.subscribe(this.#sync);
    this.#applyPreferences();
    this.#sync();
  }

  get busy(): boolean {
    return this.#controls.dragging || this.#controls.hoveredHandle !== null;
  }

  get #target(): string | null {
    const { selection } = this.#options;

    return selection.focused === null ? selection.primary : null;
  }

  dispose(): void {
    const { selection, settings, document, scene } = this.#options;
    selection.off("change", this.#sync);
    settings.off("change", this.#sync);
    document.off("change", this.#sync);
    document.off("reset", this.#sync);
    this.#stopAccess();
    this.#gesture.dispose();
    this.#stopPreferences();
    this.#controls.removeEventListener("start", this.#onStart);
    this.#controls.removeEventListener("change", this.#onChange);
    this.#controls.removeEventListener("end", this.#onEnd);
    scene.remove(this.#controls.helper);
    this.#controls.dispose();
  }
}
