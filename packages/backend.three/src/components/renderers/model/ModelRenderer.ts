// Import Third-party Dependencies
import type { AssetReference } from "@jolly-pixel/asset";
import * as THREE from "three/webgpu";
import { clone as cloneSkinned } from "three/addons/utils/SkeletonUtils.js";
import { type Actor, ActorComponent } from "@jolly-pixel/ecs";

// Import Internal Dependencies
import type { Model } from "../../../assets/loaders/parseModel.ts";
import type {
  Shader,
  ShaderUniformValues
} from "../../../assets/Shader.ts";
import { mergeDefined } from "../../../utils/mergeDefined.ts";
import { Shading } from "../shading/Shading.ts";
import {
  ModelAnimation,
  type ModelAnimationClipNameRewriter
} from "./ModelAnimation.ts";

declare module "@jolly-pixel/ecs" {
  interface ComponentTypes {
    ModelRenderer: ModelRenderer;
  }
}

export interface ModelRendererAnimationOptions<
  TClipName extends string = string
> {
  clipNameRewriter?: ModelAnimationClipNameRewriter;
  default?: TClipName;
  fadeDuration?: number;
}

export type ModelSource =
  | {
    /**
     * Model resolved from the world's asset coordinator when the actor awakes.
     */
    asset: AssetReference<Model>;
    model?: never;
  }
  | {
    model: Model;
    asset?: never;
  };

export interface ModelShadowSettings {
  /**
   * `null` keeps the flag the model loader set on every mesh.
   * @default null
   */
  castShadow: boolean | null;
  /**
   * `null` keeps the flag the model loader set on every mesh.
   * @default null
   */
  receiveShadow: boolean | null;
}

export type ModelRendererOptions<
  TClipName extends string = string
> = ModelSource & Partial<ModelShadowSettings> & {
  /**
   * Builds one material that replaces the material of every mesh.
   * @default null
   */
  shader?: Shader | null;
  /**
   * Values passed to the shader; a missing uniform keeps its declared default.
   * @default {}
   */
  uniforms?: ShaderUniformValues;
  animations?: ModelRendererAnimationOptions<TClipName>;
};

interface LoadedMesh {
  readonly mesh: THREE.Mesh;
  readonly castShadow: boolean;
  readonly receiveShadow: boolean;
}

// CONSTANTS
const kLoadedShadows: ModelShadowSettings = {
  castShadow: null,
  receiveShadow: null
};

export class ModelRenderer<
  TClipName extends string = string
> extends ActorComponent<any> {
  group: THREE.Group<THREE.Object3DEventMap>;

  #source: ModelSource;
  #model: Model | null;
  #meshes: LoadedMesh[] = [];
  #settings: ModelShadowSettings;
  #defaultClip: string;
  #shading: Shading | null;

  animation = new ModelAnimation<TClipName>(() => {
    this.needUpdate = true;
  });

  constructor(
    actor: Actor<any>,
    options: ModelRendererOptions<TClipName>
  ) {
    super({
      actor,
      typeName: "ModelRenderer",
      needUpdate: false
    });

    this.#source = options;
    this.#model = options.model ?? null;
    this.#settings = mergeDefined(kLoadedShadows, options);

    const { animations, shader = null, uniforms } = options;
    this.#defaultClip = animations?.default ?? "";
    this.#shading = shader === null ? null : new Shading(actor, {
      shader,
      uniforms
    });
    if (animations) {
      if (animations.fadeDuration !== undefined) {
        this.animation.fadeDuration = animations.fadeDuration;
      }
      if (animations.clipNameRewriter) {
        this.animation.renameClips(animations.clipNameRewriter);
      }
      if (animations.default) {
        this.animation.play(animations.default);
      }
    }
  }

  get model(): Model | null {
    return this.#model;
  }

  get shader(): Shader | null {
    return this.#shading?.shader ?? null;
  }

  get uniforms(): ShaderUniformValues {
    return this.#shading?.uniforms ?? {};
  }

  get settings(): Readonly<ModelShadowSettings> {
    return this.#settings;
  }

  get defaultClip(): string {
    return this.#defaultClip;
  }

  awake() {
    this.#model = this.#source.model ?? this.resolveAsset(this.#source.asset);
    const { object, animations } = this.#model;

    this.group = cloneSkinned(object) as THREE.Group<THREE.Object3DEventMap>;
    this.group.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.material = this.#shading?.material ?? child.material;
        this.#meshes.push({
          mesh: child,
          castShadow: child.castShadow,
          receiveShadow: child.receiveShadow
        });
      }
    });
    this.#applyShadows();
    this.actor.node.object3D.add(this.group);

    this.animation.bind(new THREE.AnimationMixer(this.group), animations);
  }

  configure(
    options: Partial<ModelShadowSettings>
  ): this {
    this.#settings = mergeDefined(this.#settings, options);
    this.#applyShadows();

    return this;
  }

  assignUniforms(
    values: ShaderUniformValues
  ): this {
    this.#shading?.assign(values);

    return this;
  }

  update(
    deltaTime: number
  ) {
    this.animation.update(deltaTime);
    if (!this.animation.isAnimating) {
      this.needUpdate = false;
    }
  }

  protected override onDestroy(): void {
    this.animation.dispose();
    this.group?.removeFromParent();
    this.#shading?.dispose();
  }

  #applyShadows(): void {
    const { castShadow, receiveShadow } = this.#settings;
    for (const loaded of this.#meshes) {
      loaded.mesh.castShadow = castShadow ?? loaded.castShadow;
      loaded.mesh.receiveShadow = receiveShadow ?? loaded.receiveShadow;
    }
  }
}
