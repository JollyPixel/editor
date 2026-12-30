// Import Third-party Dependencies
import * as THREE from "three/webgpu";
import type {
  Actor,
  LayerMask,
  Mat4,
  Quat,
  Vec3,
  Systems
} from "@jolly-pixel/ecs";

// Import Internal Dependencies
import { GlobalAudio } from "../audio/GlobalAudio.ts";
import type { ThreeRenderComponent } from "../rendering/ThreeRenderComponent.ts";
import type { PostProcessing } from "../rendering/compositing/PostProcessing.ts";
import { RenderBatches } from "../rendering/batching/RenderBatches.ts";
import { MeshResources } from "../components/renderers/mesh/MeshResources.ts";
import { FieldTextures } from "../components/renderers/shading/FieldTextures.ts";
import { disposeObject3D } from "../utils/disposeObject3D.ts";
import { ThreeSceneEnvironment } from "./ThreeSceneEnvironment.ts";
import { ActorLayers } from "./ActorLayers.ts";

declare module "@jolly-pixel/ecs" {
  interface SceneBackend {
    node: ThreeActorNode;
    graph: ThreeSceneGraph;
    audio: GlobalAudio;
    renderComponent: ThreeRenderComponent;
  }
}

// CONSTANTS
const kActors = new WeakMap<THREE.Object3D, Actor<any>>();
const kSocketMatrix = new THREE.Matrix4();

export class ThreeActorNode implements Systems.ActorNode {
  readonly object3D = new THREE.Group();

  #scene: THREE.Scene;
  #socket: THREE.Group | null = null;
  #batches: RenderBatches | null;
  #layers: ActorLayers | null = null;

  constructor(
    actor: Actor<any>,
    scene: THREE.Scene,
    batches: RenderBatches
  ) {
    this.#scene = scene;
    kActors.set(this.object3D, actor);
    this.object3D.matrixAutoUpdate = !actor.render.static;
    this.#batches = actor.render.batch ? batches : null;
    this.#batches?.track(this.object3D);
  }

  get root(): THREE.Object3D {
    return this.#socket ?? this.object3D;
  }

  attach(
    parent: Systems.ActorNode | null
  ): void {
    const target = parent === null ?
      this.#scene :
      requireThreeNode(parent).object3D;
    target.add(this.root);
    this.root.matrixWorldNeedsUpdate = true;
  }

  seat(
    socket: Readonly<Mat4> | null
  ): void {
    if (socket === null) {
      this.#unseat();

      return;
    }

    if (this.#socket === null) {
      this.#socket = new THREE.Group();
      this.object3D.parent?.add(this.#socket);
      this.#socket.add(this.object3D);
    }
    kSocketMatrix.fromArray(socket).decompose(
      this.#socket.position,
      this.#socket.quaternion,
      this.#socket.scale
    );
    this.#socket.updateMatrixWorld(false);
  }

  rename(
    name: string
  ): void {
    this.object3D.name = name;
  }

  show(
    visible: boolean
  ): void {
    this.object3D.visible = visible;
  }

  applyLayers(
    layers: LayerMask
  ): void {
    if (this.#layers === null && layers.isDefault) {
      return;
    }

    this.#layers ??= new ActorLayers(this.object3D, isActorObject);
    this.#layers.apply(layers);
  }

  place(
    position: Readonly<Vec3>,
    quaternion: Readonly<Quat>,
    scale: Readonly<Vec3>
  ): void {
    const current = this.object3D.quaternion;
    this.object3D.position.fromArray(position);
    if (
      current.x !== quaternion[0] ||
      current.y !== quaternion[1] ||
      current.z !== quaternion[2] ||
      current.w !== quaternion[3]
    ) {
      current.fromArray(quaternion);
    }
    this.object3D.scale.fromArray(scale);
    if (!this.object3D.matrixAutoUpdate) {
      this.object3D.updateMatrix();
    }
    this.object3D.updateMatrixWorld(false);
  }

  dispose(): void {
    this.#layers?.dispose();
    this.#batches?.untrack(this.object3D);
    disposeObject3D(
      this.object3D,
      { stopAt: isActorObject }
    );
    this.#socket?.removeFromParent();
    this.#socket = null;
  }

  #unseat(): void {
    const socket = this.#socket;
    if (socket === null) {
      return;
    }

    if (socket.parent === null) {
      this.object3D.removeFromParent();
    }
    else {
      socket.parent.add(this.object3D);
    }
    socket.removeFromParent();
    this.#socket = null;
  }
}

export class ThreeSceneGraph implements Systems.SceneGraph {
  readonly scene: THREE.Scene;
  readonly batches: RenderBatches;
  readonly meshResources = new MeshResources();
  readonly fieldTextures = new FieldTextures();
  postProcessing: PostProcessing | null = null;
  environment: Readonly<Systems.EnvironmentFile> | null = null;

  constructor(
    scene: THREE.Scene = new THREE.Scene()
  ) {
    this.scene = scene;
    this.batches = new RenderBatches(scene, { stopAt: isActorObject });
  }

  createNode(
    actor: Actor<any>
  ): ThreeActorNode {
    return new ThreeActorNode(actor, this.scene, this.batches);
  }

  createEnvironment(
    world: Systems.World<any, any>
  ): Systems.SceneEnvironment {
    return new ThreeSceneEnvironment(this, world);
  }

  createAudio(): GlobalAudio {
    return new GlobalAudio();
  }

  prune(
    survivors: Iterable<Systems.ActorNode>
  ): void {
    const kept = new Set<THREE.Object3D>([this.batches.root]);
    for (const node of survivors) {
      kept.add(requireThreeNode(node).root);
    }
    for (const object of [...this.scene.children]) {
      if (!kept.has(object)) {
        this.scene.remove(object);
      }
    }
  }

  dispose(): void {
    this.batches.dispose();
  }
}

export function findActor(
  object: THREE.Object3D | null
): Actor<any> | null {
  let current = object;
  while (current !== null) {
    const actor = kActors.get(current);
    if (actor !== undefined) {
      return actor;
    }
    current = current.parent;
  }

  return null;
}

function isActorObject(
  object: THREE.Object3D
): boolean {
  return kActors.has(object);
}

function requireThreeNode(
  node: Systems.ActorNode
): ThreeActorNode {
  if (node instanceof ThreeActorNode) {
    return node;
  }

  throw new Error("The actor node is not a ThreeActorNode.");
}
