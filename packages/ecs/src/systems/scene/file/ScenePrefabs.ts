// Import Internal Dependencies
import type {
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
