// Import Third-party Dependencies
import { Group } from "three";
import type {
  ModelPrototype,
  VoxelModelView,
  VoxelModelViewOptions
} from "@jolly-pixel/asset.voxel-model/runtime";

export class SceneModelCopy implements VoxelModelView {
  readonly root = new Group();
  readonly #options: VoxelModelViewOptions;
  readonly #detach: () => void;
  #copy: VoxelModelView;

  constructor(
    prototype: ModelPrototype,
    options: VoxelModelViewOptions,
    detach: () => void
  ) {
    this.#options = options;
    this.#detach = detach;
    this.#copy = prototype.copy(options.baked);
    this.root.add(this.#copy.root);
  }

  get castShadow(): boolean {
    return this.#copy.castShadow;
  }

  set castShadow(value: boolean) {
    this.#copy.castShadow = value;
  }

  get receiveShadow(): boolean {
    return this.#copy.receiveShadow;
  }

  set receiveShadow(value: boolean) {
    this.#copy.receiveShadow = value;
  }

  refresh(
    prototype: ModelPrototype
  ): void {
    const next = prototype.copy(this.#options.baked);
    next.castShadow = this.castShadow;
    next.receiveShadow = this.receiveShadow;
    this.#copy.dispose();
    this.#copy = next;
    this.root.add(next.root);
    this.requestFrame();
  }

  requestFrame(): void {
    this.#options.requestFrame();
  }

  dispose(): void {
    this.#detach();
    this.#copy.dispose();
    this.root.removeFromParent();
  }
}
