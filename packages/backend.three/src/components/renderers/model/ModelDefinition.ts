// Import Third-party Dependencies
import type { AssetReference } from "@jolly-pixel/asset";
import {
  type Actor,
  type ActorComponent,
  Systems
} from "@jolly-pixel/ecs";

// Import Internal Dependencies
import { ModelAssetType } from "../../../assets/loaders/ModelAssetLoader.ts";
import type { Model } from "../../../assets/loaders/parseModel.ts";
import {
  ShaderAssetType,
  type Shader
} from "../../../assets/Shader.ts";
import { ConfigurableDefinition } from "../../ConfigurableDefinition.ts";
import {
  applyUniformData,
  captureUniformData,
  parseUniformData,
  resolveShaderInputs
} from "../shading/shaderInputs.ts";
import { ModelRenderer } from "./ModelRenderer.ts";

export interface ModelSettings {
  /**
   * Clip played in play mode; `""` plays none.
   * @default ""
   */
  animation: string;
  /**
   * `null` keeps the flags of the model.
   * @default false
   */
  castShadow: boolean | null;
  /**
   * `null` keeps the flags of the model.
   * @default false
   */
  receiveShadow: boolean | null;
}

export interface ModelData extends ModelSettings {
  /**
   * Values of the shader's uniforms, keyed by uniform name.
   */
  uniforms: Systems.JSONObject;
}

export type ModelAssets = {
  model: Model;
  shader: Shader;
};

// CONSTANTS
export const MODEL_DEFAULTS = {
  animation: "",
  castShadow: false,
  receiveShadow: false
} as const satisfies ModelSettings;

export class ModelDefinition extends ConfigurableDefinition<
  ModelData,
  ModelRenderer,
  ModelAssets
> {
  readonly type = "Model";
  readonly className = "ModelRenderer";
  protected readonly component = ModelRenderer;
  readonly assets = {
    model: ModelAssetType,
    shader: ShaderAssetType
  };

  parse(
    data: Readonly<Systems.JSONObject>
  ): ModelData {
    const fields = new Systems.ComponentData(data);

    return {
      animation: fields.string("animation", MODEL_DEFAULTS.animation),
      castShadow: data.castShadow === null ?
        null :
        fields.boolean("castShadow", MODEL_DEFAULTS.castShadow),
      receiveShadow: data.receiveShadow === null ?
        null :
        fields.boolean("receiveShadow", MODEL_DEFAULTS.receiveShadow),
      uniforms: parseUniformData(data)
    };
  }

  create(
    actor: Actor<any>,
    data: ModelData,
    context: Systems.ComponentContext<ModelAssets>
  ): ModelRenderer | null {
    const model = context.assets.resolve("model");
    if (model === null) {
      return null;
    }

    const plays = context.mode === "play" &&
      model.animations.some((clip) => clip.name === data.animation);

    return actor.addComponentAndGet(ModelRenderer, {
      model,
      castShadow: data.castShadow,
      receiveShadow: data.receiveShadow,
      ...resolveShaderInputs(context.assets, data.uniforms),
      animations: plays ? { default: data.animation } : {}
    });
  }

  override apply(
    component: ModelRenderer,
    data: ModelData
  ): void {
    super.apply(component, data);
    applyUniformData(component, data.uniforms);
  }

  override owns(
    component: ActorComponent<any>
  ): component is ModelRenderer {
    return super.owns(component) && this.#modelReference(component) !== null;
  }

  capture(
    component: ModelRenderer,
    stored: Readonly<Systems.JSONObject>
  ): Systems.JSONObject {
    return {
      animation: new Systems.ComponentData(stored).string(
        "animation",
        component.defaultClip
      ),
      ...component.settings,
      ...captureUniformData(component, stored)
    };
  }

  captureReferences(
    component: ModelRenderer
  ): Systems.ComponentReferences {
    const model = this.#modelReference(component);
    const { shader } = component;
    const shaderReference = shader === null ?
      null :
      component.actor.world.assetCoordinator.findReference(shader, ShaderAssetType);

    return {
      assets: {
        ...model === null ? {} : { model: model.toJSON() },
        ...shaderReference === null ? {} : { shader: shaderReference.toJSON() }
      },
      bindings: {}
    };
  }

  #modelReference(
    component: ModelRenderer
  ): AssetReference<Model> | null {
    const { model } = component;

    return model === null ?
      null :
      component.actor.world.assetCoordinator.findReference(model, ModelAssetType);
  }
}
