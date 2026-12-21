// Import Third-party Dependencies
import {
  type Actor,
  ActorComponent
} from "@jolly-pixel/ecs";
import {
  scaleCollider,
  type RigidBodyEditView,
  type RigidBodySettings
} from "@jolly-pixel/physics/ecs";
import {
  HaloLines,
  type HaloLinesOptions
} from "@jolly-pixel/three";
import * as THREE from "three/webgpu";

// Import Internal Dependencies
import { outlinePoints } from "./outline.ts";

// CONSTANTS
const kWorldMatrix = new THREE.Matrix4();
const kWorldScale = new THREE.Vector3();
const kSolidColor = 0x4ade80;
const kSensorColor = 0xfbbf24;
const kLines: HaloLinesOptions = {
  fog: false,
  pickable: false,
  seeThrough: false
};

export class ColliderOutline extends ActorComponent
  implements RigidBodyEditView {
  readonly #root = new THREE.Group();
  readonly #solid = new HaloLines(kSolidColor, kLines);
  readonly #sensor = new HaloLines(kSensorColor, kLines);
  readonly #drawnScale = new THREE.Vector3();
  #settings: Readonly<RigidBodySettings>;
  #shown = true;

  constructor(
    actor: Actor<any>,
    settings: Readonly<RigidBodySettings>
  ) {
    super({
      actor,
      typeName: "ColliderOutline"
    });
    this.#settings = settings;
    this.#root.name = "ColliderOutline";
    this.#root.add(this.#solid, this.#sensor);
    actor.world.sceneManager.graph.scene.add(this.#root);
    this.#rebuild(this.#follow());
  }

  get settings(): Readonly<RigidBodySettings> {
    return this.#settings;
  }

  get shown(): boolean {
    return this.#shown;
  }

  set shown(
    value: boolean
  ) {
    this.#shown = value;
    this.#follow();
  }

  get seeThrough(): boolean {
    return this.#solid.seeThrough;
  }

  set seeThrough(
    value: boolean
  ) {
    this.#solid.seeThrough = value;
    this.#sensor.seeThrough = value;
  }

  draw(
    settings: Readonly<RigidBodySettings>
  ): void {
    this.#settings = settings;
    this.#rebuild(this.#follow());
  }

  update(): void {
    const scale = this.#follow();
    if (!scale.equals(this.#drawnScale)) {
      this.#rebuild(scale);
    }
  }

  protected override onDestroy(): void {
    this.#root.removeFromParent();
    this.#solid.dispose();
    this.#sensor.dispose();
  }

  #follow(): THREE.Vector3 {
    kWorldMatrix
      .fromArray(this.actor.transform.global.matrix)
      .decompose(this.#root.position, this.#root.quaternion, kWorldScale);
    this.#root.visible = this.#shown &&
      this.actor.transform.visibleInHierarchy;

    return kWorldScale;
  }

  #rebuild(
    scale: THREE.Vector3
  ): void {
    this.#drawnScale.copy(scale);
    const drawn = scale.x !== 0 && scale.y !== 0 && scale.z !== 0;
    const colliders = drawn ? this.#settings.colliders : [];

    this.#solid.drawSegments(outlines(
      colliders.filter((collider) => !collider.sensor),
      scale
    ));
    this.#sensor.drawSegments(outlines(
      colliders.filter((collider) => collider.sensor),
      scale
    ));
  }
}

function outlines(
  colliders: RigidBodySettings["colliders"],
  scale: THREE.Vector3
): number[] {
  return colliders.flatMap(
    (collider) => outlinePoints(scaleCollider(collider, scale))
  );
}
