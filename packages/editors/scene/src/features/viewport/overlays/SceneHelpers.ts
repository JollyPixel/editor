// Import Third-party Dependencies
import * as THREE from "three";
import {
  ActorComponent,
  type Actor
} from "@jolly-pixel/ecs";
import {
  AudioSourceComponent,
  AudioZoneComponent,
  CameraComponent,
  LightComponent
} from "@jolly-pixel/backend.three";
import { ColliderOutline } from "@jolly-pixel/backend.three/physics";
import type { Preferences } from "@jolly-pixel/preferences";

// Import Internal Dependencies
import { SCENE_PREFERENCES } from "../../../preferences.ts";
import type {
  BoundComponent,
  SceneBinding
} from "../../../scene/SceneBinding.ts";
import type { SelectionStore } from "../../../state/SelectionStore.ts";
import { AudioSourceMarker } from "./markers/AudioSourceMarker.ts";
import { AudioZoneMarker } from "./markers/AudioZoneMarker.ts";
import { CameraFrustum } from "./markers/CameraFrustum.ts";
import type { ComponentHelper } from "./markers/ComponentHelper.ts";
import { LightMarker } from "./markers/LightMarker.ts";

export interface SceneHelpersOptions {
  overlays?: THREE.Object3D;
  binding: SceneBinding;
  preferences: Preferences;
  selection: Pick<SelectionStore, "has" | "subscribe">;
}

interface DrawnHelper {
  helper: ComponentHelper;
  actorId: string;
  releasePick: () => void;
}

export class SceneHelpers extends ActorComponent {
  #binding: SceneBinding;
  #root = new THREE.Group();
  #helpers = new Map<ActorComponent<any>, DrawnHelper>();
  #preferences: Preferences;
  #selection: SceneHelpersOptions["selection"];

  #add = (
    bound: BoundComponent
  ): void => {
    const helper = createHelper(bound.component);
    if (helper === null) {
      return;
    }

    helper.root.selected = this.#selection.has(bound.actorId);
    this.#helpers.set(bound.component, {
      helper,
      actorId: bound.actorId,
      releasePick: this.#binding.addPickTarget(helper.root, bound.actorId, helper.bounds)
    });
    this.#root.add(helper.root);
  };

  #drop = (
    component: ActorComponent<any>
  ): void => {
    const drawn = this.#helpers.get(component);
    if (drawn === undefined) {
      return;
    }

    this.#helpers.delete(component);
    drawn.releasePick();
    this.#root.remove(drawn.helper.root);
    drawn.helper.dispose();
  };

  #select = (): void => {
    for (const { helper, actorId } of this.#helpers.values()) {
      helper.root.selected = this.#selection.has(actorId);
    }
    this.actor.world.invalidate();
  };

  constructor(
    actor: Actor,
    options: SceneHelpersOptions
  ) {
    super({
      actor,
      typeName: "SceneHelpers"
    });
    this.#binding = options.binding;
    this.#preferences = options.preferences;
    this.#selection = options.selection;
    this.#root.visible = this.#preferences.values(SCENE_PREFERENCES).helpers;
    const overlays = options.overlays ?? actor.world.sceneManager.graph.scene;
    overlays.add(this.#root);

    for (const bound of this.#binding.components()) {
      this.#add(bound);
    }
    this.#binding.on("componentBuilt", this.#add);
    this.#binding.on("componentDropped", this.#drop);
    this.addTeardown(this.#selection.subscribe("change", this.#select));
    this.addTeardown(this.#preferences.watch(SCENE_PREFERENCES, (values) => {
      this.#root.visible = values.helpers;
      actor.world.invalidate();
    }));
    this.addTeardown(() => {
      this.#binding.off("componentBuilt", this.#add);
      this.#binding.off("componentDropped", this.#drop);
      for (const component of [...this.#helpers.keys()]) {
        this.#drop(component);
      }
      this.#root.removeFromParent();
    });
  }

  showsComponent(
    componentId: string
  ): boolean {
    const component = this.#binding.component(componentId);
    if (component === null || !component.actor.transform.visibleInHierarchy) {
      return false;
    }

    const { colliders, helpers } = this.#preferences.values(SCENE_PREFERENCES);
    if (component instanceof ColliderOutline) {
      return colliders && component.settings.colliders.length > 0;
    }

    return helpers && this.#helpers.has(component);
  }

  update(): void {
    for (const [component, { helper }] of this.#helpers) {
      helper.root.visible = component.actor.transform.visibleInHierarchy;
      helper.sync();
    }
  }
}

function createHelper(
  component: ActorComponent<any>
): ComponentHelper | null {
  if (component instanceof CameraComponent) {
    return new CameraFrustum(component);
  }
  if (component instanceof LightComponent) {
    return new LightMarker(component);
  }
  if (component instanceof AudioSourceComponent) {
    return new AudioSourceMarker(component);
  }
  if (component instanceof AudioZoneComponent) {
    return new AudioZoneMarker(component);
  }

  return null;
}
