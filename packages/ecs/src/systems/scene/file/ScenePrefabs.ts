// Import Internal Dependencies
import {
  ActorInstance,
  type InstanceSources
} from "./ActorInstance.ts";
import type {
  SceneActorFile,
  SceneFile,
  SceneTemplateFile
} from "./SceneFile.ts";

export type ScenePrefabFile = Pick<SceneFile, "actors" | "templates">;

export interface ScenePrefabs {
  find(
    sceneId: string
  ): Readonly<ScenePrefabFile> | null;
}

export interface SceneTemplates {
  find(
    templateId: string
  ): Readonly<SceneTemplateFile> | null;
}

export const NO_SCENE_PREFABS: ScenePrefabs = {
  find: () => null
};

export const NO_SCENE_TEMPLATES: SceneTemplates = {
  find: () => null
};

export function sceneTemplates(
  file: Readonly<Pick<SceneFile, "templates">>
): SceneTemplates {
  const templates = new Map(
    (file.templates ?? []).map((template) => [template.id, template])
  );

  return {
    find: (templateId) => templates.get(templateId) ?? null
  };
}

export function expandedSceneActors(
  actors: Iterable<SceneActorFile>,
  prefabs: ScenePrefabs,
  sceneId?: string
): IterableIterator<SceneActorFile> {
  return expand(actors, {
    prefabs,
    templates: NO_SCENE_TEMPLATES,
    sceneId
  });
}

export function expandedSceneFile(
  file: Readonly<ScenePrefabFile>,
  prefabs: ScenePrefabs,
  sceneId?: string
): IterableIterator<SceneActorFile> {
  return expand(file.actors, {
    prefabs,
    templates: sceneTemplates(file),
    sceneId
  });
}

function* expand(
  actors: Iterable<SceneActorFile>,
  sources: InstanceSources,
  chain: readonly string[] = sources.sceneId === undefined ? [] : [sources.sceneId]
): IterableIterator<SceneActorFile> {
  for (const actor of actors) {
    const instance = ActorInstance.parse(actor, chain);
    const expansion = instance?.expand(sources) ?? null;
    if (instance === null || expansion === null) {
      yield actor;
      continue;
    }

    yield expansion.components.length === 0 ? actor : {
      ...actor,
      components: [...expansion.components, ...actor.components]
    };
    yield* expand(expansion.actors, sources, instance.innerChain);
  }
}
