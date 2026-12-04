// Import Third-party Dependencies
import * as THREE from "three";
import {
  ActorComponent,
  type Actor
} from "@jolly-pixel/ecs";
import type { OrbitFlyCamera } from "@jolly-pixel/backend.three";
import { ColliderOutline } from "@jolly-pixel/backend.three/physics";
import {
  ComponentChange,
  type SceneDocument
} from "@jolly-pixel/asset.scene/client";
import { RIGID_BODY_DEFINITION } from "@jolly-pixel/asset.scene/runtime";
import {
  jsonCopy,
  type ContentBounds
} from "@jolly-pixel/editor.host/scene";
import type { SceneColliderSettings } from "@jolly-pixel/physics/ecs";
import type { Preferences } from "@jolly-pixel/preferences";
import {
  BoxControls,
  MarqueeBox,
  clientToNdc,
  type BoxDragEvent,
  type BoxEndEvent
} from "@jolly-pixel/three";

// Import Internal Dependencies
import type { SceneAccess } from "../../../access/SceneAccess.ts";
import {
  colliderBounds,
  fitCollider,
  moveCollider
} from "../../../components/builtIn/colliderFit.ts";
import { SCENE_PREFERENCES } from "../../../preferences.ts";
import type { SceneBinding } from "../../../scene/SceneBinding.ts";
import type { SceneDraft } from "../../../state/SceneDraft.ts";
import type { SelectionStore } from "../../../state/SelectionStore.ts";
import { ColliderFill } from "./ColliderFill.ts";
import { DraftGesture } from "../DraftGesture.ts";
import {
  gridAnchor,
  type GridAnchor
} from "../gridAnchor.ts";

// CONSTANTS
const kMinSize = {
  x: 0.01,
  y: 0.01,
  z: 0.01
};
const kMarqueeColors = ["#4ade80", "#14532d"] as const;
const kMatrix = new THREE.Matrix4();
const kInverse = new THREE.Matrix4();
const kPosition = new THREE.Vector3();
const kScale = new THREE.Vector3();
const kBox = new THREE.Box3();
const kShown = new THREE.Box3();
const kPoint = new THREE.Vector3();
const kHit = new THREE.Vector3();
const kRay = new THREE.Ray();
const kNdc = new THREE.Vector2();

type Colliders = readonly Readonly<SceneColliderSettings>[];

export interface ColliderHandlesOptions {
  camera: Pick<OrbitFlyCamera, "camera" | "enabled">;
  binding: Pick<
    SceneBinding,
    "component" | "componentEntry" | "components" | "subscribe"
  >;
  document: Pick<SceneDocument, "on" | "off">;
  draft: Pick<SceneDraft, "component" | "components">;
  selection: Pick<SelectionStore, "focused">;
  preferences: Pick<Preferences, "values" | "watch">;
  access: Pick<SceneAccess, "can">;
}

interface ColliderTarget {
  componentId: string;
  actor: Actor<any>;
  colliders: Colliders;
}

interface ColliderDrag {
  index: number;
  colliders: Colliders;
}

export class ColliderHandles extends ActorComponent {
  #options: ColliderHandlesOptions;
  #group = new THREE.Group();
  #marquee = new MarqueeBox({
    colors: kMarqueeColors,
    xray: true
  });
  #fill = new ColliderFill();
  #controls: BoxControls<MarqueeBox>;
  #gesture: DraftGesture<ComponentChange>;
  #raycaster = new THREE.Raycaster();
  #scale = new THREE.Vector3(1, 1, 1);
  #anchor: GridAnchor = {
    position: new THREE.Vector3(),
    origin: new THREE.Vector3()
  };
  #target: ColliderTarget | null = null;
  #index = 0;
  #drag: ColliderDrag | null = null;

  #onPointerDown = (
    event: PointerEvent
  ): void => {
    const target = this.#target;
    if (
      event.button !== 0 ||
      target === null ||
      this.#controls.isOverHandle(event)
    ) {
      return;
    }

    const index = this.#pick(event, target.colliders);
    if (index !== null && index !== this.#index) {
      this.#index = index;
      this.#showCollider(target.colliders[index]);
      this.#controls.attach(this.#marquee, { from: event });
    }
  };

  #onStart = (): void => {
    const target = this.#target;
    if (target === null) {
      return;
    }

    this.#drag = {
      index: this.#index,
      colliders: target.colliders
    };
    this.#gesture.begin(target.componentId);
  };

  #onChange = (
    event: BoxDragEvent
  ): void => {
    const drag = this.#drag;
    if (drag === null) {
      return;
    }

    kBox.min.copy(event.min);
    kBox.max.copy(event.min).add(event.size);
    const bounds = this.#toActorSpace(kBox);
    const colliders = drag.colliders.map((collider, index) => {
      if (index !== drag.index) {
        return collider;
      }

      return event.mode === "move" ?
        moveCollider(collider, bounds) :
        fitCollider(collider, bounds, event.axis);
    });
    this.#gesture.edit(new ComponentChange({
      data: {
        colliders: colliders.map((collider) => jsonCopy(collider))
      }
    }));
  };

  #onEnd = (
    event: BoxEndEvent
  ): void => {
    this.#drag = null;
    if (event.changed && !event.cancelled) {
      this.#gesture.end();
    }
    else {
      this.#gesture.cancel();
    }
  };

  constructor(
    actor: Actor,
    options: ColliderHandlesOptions
  ) {
    super({
      actor,
      typeName: "ColliderHandles"
    });
    this.#options = options;

    const { canvas } = actor.world.renderer;
    this.#controls = new BoxControls<MarqueeBox>(
      options.camera.camera,
      canvas,
      {
        snap: null,
        minSize: kMinSize,
        moveAxes: "xyz",
        resizeAxes: "xyz"
      }
    );
    this.#gesture = new DraftGesture({
      camera: options.camera,
      document: options.document,
      channel: options.draft.components,
      onInterrupt: () => this.#controls.cancel()
    });
    this.#controls.addEventListener("start", this.#onStart);
    this.#controls.addEventListener("change", this.#onChange);
    this.#controls.addEventListener("end", this.#onEnd);
    canvas.addEventListener("pointerdown", this.#onPointerDown, true);

    this.#group.name = "ColliderHandles";
    this.#group.visible = false;
    this.#group.add(this.#fill, this.#marquee);
    actor.world.sceneManager.graph.scene.add(this.#group);

    const { binding, preferences } = options;
    for (const { component } of binding.components()) {
      this.#showOutline(component);
    }
    this.addTeardown(binding.subscribe("componentBuilt", ({ component }) => {
      this.#showOutline(component);
    }));
    this.addTeardown(preferences.watch(SCENE_PREFERENCES, () => {
      for (const { component } of binding.components()) {
        this.#showOutline(component);
      }
      actor.world.invalidate();
    }));
    this.addTeardown(actor.world.keepAlive(() => this.#group.visible));
    this.addTeardown(() => {
      canvas.removeEventListener("pointerdown", this.#onPointerDown, true);
      this.#controls.removeEventListener("start", this.#onStart);
      this.#controls.removeEventListener("change", this.#onChange);
      this.#controls.removeEventListener("end", this.#onEnd);
      this.#controls.dispose();
      this.#gesture.dispose();
      this.#group.removeFromParent();
      this.#marquee.dispose();
      this.#fill.dispose();
    });
  }

  get busy(): boolean {
    return this.#controls.dragging;
  }

  update(): void {
    const values = this.#options.preferences.values(SCENE_PREFERENCES);
    const step = values.snap ? values.snapMove : null;
    const target = this.#resolveTarget();
    if (target === null || !this.#followActor(target.actor, step)) {
      this.#hide();

      return;
    }

    if (
      target.componentId !== this.#target?.componentId ||
      this.#index >= target.colliders.length
    ) {
      this.#index = 0;
    }
    this.#target = target;
    this.#controls.snap = step;
    const collider = target.colliders[this.#index];
    if (collider === undefined) {
      this.#hide();

      return;
    }
    if (!this.#controls.dragging) {
      this.#showCollider(collider);
    }
    this.#fill.draw(collider, this.#scale, this.#anchor.origin);

    this.#group.visible = true;
    if (this.#controls.box === null) {
      this.#controls.attach(this.#marquee);
    }
  }

  #showOutline(
    component: ActorComponent<any>
  ): void {
    if (component instanceof ColliderOutline) {
      component.shown = this.#options.preferences
        .values(SCENE_PREFERENCES)
        .colliders;
    }
  }

  #resolveTarget(): ColliderTarget | null {
    const { selection, binding, draft, access, preferences } = this.#options;
    const { focused } = selection;
    if (
      focused === null ||
      !access.can("components", focused.componentId) ||
      !preferences.values(SCENE_PREFERENCES).colliders
    ) {
      return null;
    }

    const { componentId } = focused;
    const outline = binding.component(componentId);
    const entry = binding.componentEntry(componentId);
    if (
      !(outline instanceof ColliderOutline) ||
      entry === null ||
      !outline.actor.transform.visibleInHierarchy
    ) {
      return null;
    }

    const { data } = draft.component(entry);

    return {
      componentId,
      actor: outline.actor,
      colliders: RIGID_BODY_DEFINITION.parse(data).colliders
    };
  }

  #followActor(
    actor: Actor<any>,
    step: number | null
  ): boolean {
    kMatrix
      .fromArray(actor.transform.global.matrix)
      .decompose(kPosition, this.#group.quaternion, kScale);
    if (kScale.x === 0 || kScale.y === 0 || kScale.z === 0) {
      return false;
    }

    this.#scale.copy(kScale);
    gridAnchor(kPosition, this.#group.quaternion, step, this.#anchor);
    this.#group.position.copy(this.#anchor.position);
    this.#group.updateMatrixWorld(true);

    return true;
  }

  #toBoxSpace(
    bounds: Readonly<ContentBounds>,
    target: THREE.Box3
  ): THREE.Box3 {
    const { origin } = this.#anchor;

    return target
      .makeEmpty()
      .expandByPoint(kPoint.copy(bounds.min).multiply(this.#scale).add(origin))
      .expandByPoint(kPoint.copy(bounds.max).multiply(this.#scale).add(origin));
  }

  #toActorSpace(
    box: THREE.Box3
  ): ContentBounds {
    const { origin } = this.#anchor;
    const local = new THREE.Box3()
      .expandByPoint(kPoint.copy(box.min).sub(origin).divide(this.#scale))
      .expandByPoint(kPoint.copy(box.max).sub(origin).divide(this.#scale));

    return {
      min: local.min,
      max: local.max
    };
  }

  #showCollider(
    collider: Readonly<SceneColliderSettings>
  ): void {
    this.#toBoxSpace(colliderBounds(collider), kBox);
    if (!this.#marquee.toBox3(kShown).equals(kBox)) {
      this.#marquee.fromBox3(kBox);
    }
  }

  #hide(): void {
    this.#target = null;
    this.#group.visible = false;
    this.#controls.detach();
  }

  #pick(
    event: PointerEvent,
    colliders: Colliders
  ): number | null {
    const { canvas } = this.actor.world.renderer;
    const ndc = clientToNdc(canvas, event.clientX, event.clientY, kNdc);
    if (ndc === null) {
      return null;
    }

    this.#raycaster.setFromCamera(ndc, this.#options.camera.camera);
    kRay
      .copy(this.#raycaster.ray)
      .applyMatrix4(kInverse.copy(this.#group.matrixWorld).invert());

    let nearest: number | null = null;
    let nearestDistance = Infinity;
    for (const [index, collider] of colliders.entries()) {
      this.#toBoxSpace(colliderBounds(collider), kBox);
      if (
        kBox.containsPoint(kRay.origin) ||
        kRay.intersectBox(kBox, kHit) === null
      ) {
        continue;
      }

      const distance = kHit.distanceTo(kRay.origin);
      if (distance < nearestDistance) {
        nearestDistance = distance;
        nearest = index;
      }
    }

    return nearest;
  }
}
