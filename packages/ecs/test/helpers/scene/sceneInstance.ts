// Import Node.js Dependencies
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  AssetType,
  type AssetReferenceData
} from "@jolly-pixel/asset";

// Import Internal Dependencies
import {
  type Actor,
  ActorComponent
} from "../../../src/actor/index.ts";
import { HeadlessWorld } from "../../../src/systems/HeadlessWorld.ts";
import {
  ComponentDefinitions,
  SceneInstance,
  type ComponentContext,
  type ComponentDefinition,
  type SceneActorFile,
  type SceneInstanceOptions
} from "../../../src/systems/scene/file/index.ts";
import { createCaptureLogger } from "../captureLogger.ts";
import { MARKERS_DEFINITION } from "./markers.ts";

// CONSTANTS
export const TEXTURE_ASSET = new AssetType<string>("texture");

export interface TagOptions {
  label: string;
  context: ComponentContext;
}

export class TagComponent extends ActorComponent {
  label: string;
  readonly built: ComponentContext;

  constructor(
    actor: Actor,
    options: TagOptions
  ) {
    super({ actor, typeName: "Tag" });
    this.label = options.label;
    this.built = options.context;
  }
}

export const TAG_DEFINITION: ComponentDefinition<string, TagComponent> = {
  type: "Tag",
  assets: { map: TEXTURE_ASSET, empty: TEXTURE_ASSET, absent: TEXTURE_ASSET },
  parse: (data) => (typeof data.label === "string" ? data.label : "default"),
  create: (actor, label, context) => actor.addComponentAndGet(TagComponent, { label, context })
};

export interface CreateInstanceOptions
  extends Partial<Omit<SceneInstanceOptions, "world" | "components" | "assets">> {
  definitions?: ComponentDefinition<any, any>[];
  actors?: SceneActorFile[];
}

export function createInstance(
  options: CreateInstanceOptions = {}
) {
  const { definitions = [], actors = [], ...rest } = options;
  const { logger, warnings } = createCaptureLogger();
  const world = new HeadlessWorld({ logger });
  const resolved: AssetReferenceData[] = [];
  const instance = new SceneInstance({
    world,
    mode: "edit",
    components: new ComponentDefinitions().register(
      TAG_DEFINITION,
      MARKERS_DEFINITION,
      ...definitions
    ),
    assets: {
      resolve: (reference) => {
        resolved.push(reference);

        return `value:${reference.id}` as never;
      }
    },
    ...rest
  });
  instance.add(actors);

  return {
    world,
    instance,
    warnings,
    resolved,
    tree: world.sceneManager.tree,
    actor(id: string): Actor {
      const actor = instance.actor(id);
      assert.ok(actor, `actor "${id}" is not built`);

      return actor;
    },
    tag(id: string): TagComponent {
      const component = instance.component(id);
      assert.ok(component instanceof TagComponent, `component "${id}" is not a built tag`);

      return component;
    }
  };
}
