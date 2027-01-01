// Import Third-party Dependencies
import * as THREE from "three";
import {
  ActorComponent,
  type Actor,
  type Systems
} from "@jolly-pixel/ecs";
import type {
  ComponentChange,
  SceneActorView,
  SceneComponentView,
  SceneDocument
} from "@jolly-pixel/asset.scene/client";
import type { Preferences } from "@jolly-pixel/preferences";
import {
  AnchorGizmo,
  pickPoint,
  TransformControls,
  type TransformEndEvent
} from "@jolly-pixel/three";

// Import Internal Dependencies
import type { ViewportFlyControls } from "./ViewportFlyControls.ts";
import type { SceneAccess } from "../../access/SceneAccess.ts";
import { ComponentInspection } from "../../components/ComponentInspection.ts";
import {
  editablePoints,
  type EditablePoint
} from "../../components/editablePoints.ts";
import type { SceneComponents } from "../../components/SceneComponents.ts";
import { SCENE_PREFERENCES } from "../../preferences.ts";
import { withInstanceComponents } from "../../scene/expandedNodes.ts";
import type { SceneBinding } from "../../scene/SceneBinding.ts";
import {
  pointFrame,
  roundedVector
} from "../../scene/sceneTransform.ts";
import type { SceneDraft } from "../../state/SceneDraft.ts";
import type { SelectionStore } from "../../state/SelectionStore.ts";
import { DraftGesture } from "./DraftGesture.ts";

// CONSTANTS
const kPickRadius = 0.2;
const kLineRenderOrder = 998;
const kLineMaterial = {
  color: "#6bc4f5",
  transparent: true,
  opacity: 0.75,
  depthTest: false
} as const;

export interface PointHandlesOptions {
  overlays?: THREE.Object3D;
  flyControls: Pick<ViewportFlyControls, "camera" | "enabled">;
  binding: Pick<
    SceneBinding,
    "actor" | "actorEntry" | "instanceComponents" | "lineage" | "findAnchor" | "subscribe"
  >;
  document: Pick<SceneDocument, "tree" | "on" | "off" | "subscribe">;
  draft: Pick<SceneDraft, "transform" | "component" | "components" | "subscribe">;
  selection: Pick<SelectionStore, "primary" | "focused" | "focus" | "subscribe">;
  preferences: Pick<Preferences, "values" | "watch">;
  access: Pick<SceneAccess, "can" | "subscribe">;
  components: Pick<SceneComponents, "find">;
  assets: Systems.ComponentAssetResolver;
}

interface ScenePoint {
  componentId: string;
  point: EditablePoint;
}

export class PointHandles extends ActorComponent {
  #options: PointHandlesOptions;
  #overlays: THREE.Object3D;
  #controls: TransformControls;
  #gesture: DraftGesture<ComponentChange>;
  #points: readonly ScenePoint[] = [];
  #markers: AnchorGizmo[] = [];
  #index = 0;
  #frame = new THREE.Matrix4();
  #inverse = new THREE.Matrix4();
  #lines = new THREE.LineSegments(
    new THREE.BufferGeometry(),
    new THREE.LineBasicMaterial(kLineMaterial)
  );

  #sync = (): void => {
    if (this.#gesture.active) {
      return;
    }

    const owner = this.#shownOwner();
    const points = owner !== null && this.#followOwner(owner) ?
      this.#ownerPoints(owner) :
      [];
    this.#index = this.#pickedIndex(points);
    this.#points = points;
    this.#place();
    this.actor.world.invalidate();
  };

  #refresh = (): void => {
    this.#controls.cancel();
    this.#sync();
  };

  #applyPreferences = (): void => {
    const values = this.#options.preferences.values(SCENE_PREFERENCES);
    this.#controls.snap = values.snap ? { translate: values.snapMove } : {};
    this.#controls.pixelSize = values.gizmoSize;
    this.actor.world.invalidate();
  };

  #onStart = (): void => {
    this.#gesture.begin(this.#points[this.#index].componentId);
  };

  #onChange = (): void => {
    const offset = this.#markers[this.#index].position
      .clone()
      .applyMatrix4(this.#inverse);
    this.#gesture.edit(this.#points[this.#index].point.edit(roundedVector(offset)));
    this.#drawLines();
    this.actor.world.invalidate();
  };

  #onEnd = (
    event: TransformEndEvent
  ): void => {
    if (event.changed && !event.cancelled) {
      this.#gesture.end();
    }
    else {
      this.#gesture.cancel();
    }
    this.#sync();
  };

  constructor(
    actor: Actor,
    options: PointHandlesOptions
  ) {
    super({
      actor,
      typeName: "PointHandles"
    });
    this.#options = options;

    const { world } = actor;
    const { flyControls, document, draft, selection, binding, preferences, access } = options;
    this.#controls = new TransformControls(flyControls.camera.threeCamera, world.renderer.canvas);
    this.#gesture = new DraftGesture({
      flyControls,
      document,
      channel: draft.components,
      onInterrupt: () => this.#controls.cancel()
    });
    this.#controls.addEventListener("start", this.#onStart);
    this.#controls.addEventListener("change", this.#onChange);
    this.#controls.addEventListener("end", this.#onEnd);
    this.#lines.renderOrder = kLineRenderOrder;
    this.#lines.frustumCulled = false;
    this.#overlays = options.overlays ?? world.sceneManager.graph.scene;
    this.#overlays.add(this.#lines, this.#controls.helper);

    this.addTeardown(selection.subscribe("change", this.#refresh));
    this.addTeardown(document.subscribe("change", this.#sync));
    this.addTeardown(document.subscribe("reset", this.#refresh));
    this.addTeardown(binding.subscribe("actorsChange", this.#sync));
    this.addTeardown(binding.subscribe("anchorsChange", this.#sync));
    this.addTeardown(draft.subscribe("change", this.#sync));
    this.addTeardown(access.subscribe(this.#refresh));
    this.addTeardown(preferences.watch(SCENE_PREFERENCES, this.#applyPreferences));
    this.addTeardown(() => {
      this.#controls.cancel();
      this.#gesture.dispose();
      this.#controls.helper.removeFromParent();
      this.#controls.dispose();
      this.#resizeMarkers(0);
      this.#lines.removeFromParent();
      this.#lines.geometry.dispose();
      this.#lines.material.dispose();
    });
    this.#applyPreferences();
    this.#sync();
  }

  get busy(): boolean {
    return this.#controls.dragging || this.#controls.hoveredHandle !== null;
  }

  pick(
    ray: THREE.Ray
  ): boolean {
    const { selection } = this.#options;
    const ownerId = selection.primary;
    const index = pickPoint(
      ray,
      this.#markers.map(({ position }) => position),
      kPickRadius
    );
    if (index === null || ownerId === null) {
      return false;
    }

    this.#index = index;
    selection.focus({
      ownerId,
      componentId: this.#points[index].componentId
    });
    this.#sync();

    return true;
  }

  #shownOwner(): SceneActorView | null {
    const { selection, document, binding } = this.#options;
    const id = selection.primary;
    if (
      id === null ||
      document.tree.isLocked(id) ||
      !binding.actor(id)?.transform.visibleInHierarchy
    ) {
      return null;
    }

    return binding.actorEntry(id);
  }

  #followOwner(
    owner: SceneActorView
  ): boolean {
    const { binding, draft } = this.#options;
    this.#frame.copy(pointFrame(binding, owner, draft.transform(owner).position));
    this.#inverse.copy(this.#frame).invert();

    return this.#frame.determinant() !== 0;
  }

  #ownerPoints(
    owner: SceneActorView
  ): ScenePoint[] {
    const { selection, access, binding } = this.#options;
    const { focused } = selection;

    return withInstanceComponents(owner, binding).components
      .filter(({ id }) => (
        (focused === null || focused.componentId === id) &&
        access.can("components", id)
      ))
      .flatMap((component) => this.#componentPoints(component));
  }

  #componentPoints(
    component: SceneComponentView
  ): ScenePoint[] {
    const { components, draft, assets } = this.#options;
    const kind = components.find(component.type);
    if (kind === undefined) {
      return [];
    }

    return Array.from(
      editablePoints(new ComponentInspection(draft.component(component), kind, assets)),
      (point) => {
        return {
          componentId: component.id,
          point
        };
      }
    );
  }

  #pickedIndex(
    points: readonly ScenePoint[]
  ): number {
    const picked: ScenePoint | undefined = this.#points[this.#index];
    if (picked === undefined) {
      return 0;
    }

    const index = points.findIndex(({ componentId, point }) => (
      componentId === picked.componentId &&
      point.key === picked.point.key
    ));
    if (index !== -1) {
      return index;
    }

    return points[this.#index]?.componentId === picked.componentId ? this.#index : 0;
  }

  #place(): void {
    const isFocused = this.#options.selection.focused !== null;
    this.#resizeMarkers(this.#points.length);
    for (const [index, { point }] of this.#points.entries()) {
      const marker = this.#markers[index];
      marker.position.copy(point.position).applyMatrix4(this.#frame);
      marker.selected = isFocused && index === this.#index;
    }
    this.#drawLines();

    const target = this.#markers.find(({ selected }) => selected);
    if (target === undefined) {
      this.#controls.detach();
    }
    else {
      this.#controls.attach(target);
    }
  }

  #resizeMarkers(
    count: number
  ): void {
    if (count === this.#markers.length) {
      return;
    }

    for (const marker of this.#markers.splice(count)) {
      marker.removeFromParent();
      marker.dispose();
    }
    while (this.#markers.length < count) {
      const marker = new AnchorGizmo();
      this.#markers.push(marker);
      this.#overlays.add(marker);
    }
    this.#lines.geometry.dispose();
    this.#lines.geometry = new THREE.BufferGeometry();
  }

  #drawLines(): void {
    const origin = new THREE.Vector3().setFromMatrixPosition(this.#frame);
    this.#lines.visible = this.#markers.length > 0;
    this.#lines.geometry.setFromPoints(this.#markers.flatMap(
      ({ position }) => [origin, position]
    ));
  }
}
