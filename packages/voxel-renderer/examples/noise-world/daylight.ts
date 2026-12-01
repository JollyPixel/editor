// Import Third-party Dependencies
import * as THREE from "three/webgpu";
import {
  normalize,
  positionLocal
} from "three/tsl";
import {
  Actor,
  ActorComponent
} from "@jolly-pixel/ecs";

// Import Internal Dependencies
import {
  HorizonFog,
  type HorizonFogOptions
} from "./fog.ts";
import {
  skyColor,
  SUN_DIRECTION
} from "./sky.ts";

// CONSTANTS
const kShadowRadius = 128;
const kShadowMapSize = 2048;
const kShadowSnap = 32;
const kShadowFloor = 0;
const kShadowCeiling = 128;
const kShadowFocusHeight = (kShadowFloor + kShadowCeiling) / 2;
const kShadowMargin = 8;
const kCasterRefreshSeconds = 0.25;

export interface DaylightOptions {
  camera: THREE.Camera;
  scene: THREE.Scene;
  renderer: THREE.WebGPURenderer;
  fog?: HorizonFogOptions;
}

export class Daylight extends ActorComponent {
  readonly hemisphere = new THREE.HemisphereLight("#bcd6f2", "#8a7454", 1.15);
  readonly sun = new THREE.DirectionalLight("#ffe2b8", 2.7);
  readonly fog: HorizonFog;

  #camera: THREE.Camera;
  #renderer: THREE.WebGPURenderer;
  #focus = new THREE.Vector3();
  #anchor = new THREE.Vector2(Infinity, Infinity);
  #lightX = new THREE.Vector3();
  #lightY = new THREE.Vector3();
  #sphere = new THREE.Sphere();
  #sunDistance: number;
  #castersDirty = false;
  #sinceRefresh = 0;
  #shadowsDirty = true;

  constructor(
    actor: Actor<any>,
    options: DaylightOptions
  ) {
    super({
      actor,
      typeName: "Daylight"
    });

    const { camera, scene, renderer, fog } = options;
    this.#camera = camera;
    this.#renderer = renderer;
    this.fog = new HorizonFog(fog);

    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true;

    scene.background = null;
    scene.backgroundNode = skyColor(normalize(positionLocal), SUN_DIRECTION);
    scene.fog = null;
    scene.fogNode = this.fog.node;

    this.#lightX
      .crossVectors(THREE.Object3D.DEFAULT_UP, SUN_DIRECTION)
      .normalize();
    this.#lightY.crossVectors(SUN_DIRECTION, this.#lightX);

    const tilt = Math.abs(this.#lightY.y) * kShadowRadius;
    const halfSlab = (kShadowCeiling - kShadowFloor) / 2;
    this.#sunDistance = ((halfSlab + tilt) / SUN_DIRECTION.y) + kShadowMargin;

    const { shadow } = this.sun;
    shadow.mapSize.set(kShadowMapSize, kShadowMapSize);
    shadow.bias = -0.0002;
    shadow.normalBias = 0.05;
    shadow.camera.left = -kShadowRadius;
    shadow.camera.right = kShadowRadius;
    shadow.camera.top = kShadowRadius;
    shadow.camera.bottom = -kShadowRadius;
    shadow.camera.near = 0.5;
    shadow.camera.far = this.#sunDistance * 2;
    shadow.autoUpdate = false;
    this.sun.castShadow = true;

    scene.add(this.hemisphere, this.sun, this.sun.target);
  }

  get shadows(): boolean {
    return this.#renderer.shadowMap.enabled;
  }

  set shadows(
    value: boolean
  ) {
    this.#renderer.shadowMap.enabled = value;
    this.#shadowsDirty = true;
  }

  watchCasters(
    group: THREE.Object3D
  ): void {
    const onCasterChange = ({ child }: { child: THREE.Object3D; }) => {
      if (this.#overlapsShadow(child)) {
        this.#castersDirty = true;
      }
    };
    group.addEventListener("childadded", onCasterChange);
    group.addEventListener("childremoved", onCasterChange);
  }

  update(): void {
    this.#camera.getWorldPosition(this.#focus);
    const x = snap(this.#focus.dot(this.#lightX));
    const y = snap(this.#focus.dot(this.#lightY));
    if (x !== this.#anchor.x || y !== this.#anchor.y) {
      this.#anchor.set(x, y);
      this.#placeSun(x, y);
      this.#shadowsDirty = true;
    }

    this.#sinceRefresh += this.actor.world.time.unscaledDelta;
    if (this.#castersDirty && this.#sinceRefresh >= kCasterRefreshSeconds) {
      this.#castersDirty = false;
      this.#shadowsDirty = true;
    }

    if (this.#shadowsDirty && this.shadows) {
      this.sun.shadow.needsUpdate = true;
      this.#shadowsDirty = false;
      this.#sinceRefresh = 0;
    }
  }

  #placeSun(
    x: number,
    y: number
  ): void {
    const depth = (kShadowFocusHeight - (this.#lightY.y * y)) / SUN_DIRECTION.y;
    this.#focus
      .copy(this.#lightX)
      .multiplyScalar(x)
      .addScaledVector(this.#lightY, y)
      .addScaledVector(SUN_DIRECTION, depth);

    this.sun.target.position.copy(this.#focus);
    this.sun.position
      .copy(SUN_DIRECTION)
      .multiplyScalar(this.#sunDistance)
      .add(this.#focus);
  }

  #overlapsShadow(
    object: THREE.Object3D
  ): boolean {
    const geometry = (object as Partial<THREE.Mesh>).geometry;
    if (!geometry?.boundingSphere || !Number.isFinite(this.#anchor.x)) {
      return true;
    }

    object.updateWorldMatrix(true, false);
    this.#sphere.copy(geometry.boundingSphere).applyMatrix4(object.matrixWorld);
    const reach = kShadowRadius + this.#sphere.radius;
    const { center } = this.#sphere;

    return Math.abs(center.dot(this.#lightX) - this.#anchor.x) <= reach &&
      Math.abs(center.dot(this.#lightY) - this.#anchor.y) <= reach;
  }
}

function snap(
  value: number
): number {
  return Math.round(value / kShadowSnap) * kShadowSnap;
}
