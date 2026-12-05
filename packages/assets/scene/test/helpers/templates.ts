// Import Internal Dependencies
import { SceneTransform } from "#src/model/SceneTransform.ts";
import type {
  SceneNodeJSON,
  SceneTemplateJSON
} from "#src/model/types.ts";
import {
  actor,
  component,
  folder,
  template
} from "./scene.ts";

// CONSTANTS
export const LIBRARY_SCENE = { id: "library", kind: "scene" } as const;

export function lightedTemplate(
  id: string
): SceneTemplateJSON {
  return template(id, { components: [component(`${id}-light`)] });
}

export function templatedActors(): SceneNodeJSON[] {
  return [
    lightedTemplate("T"),
    actor("trunk", { parentId: "T", components: [component("bark")] }),
    folder("F", { parentId: "trunk" }),
    actor("cone", { parentId: "F" }),
    lightedTemplate("U"),
    actor("A"),
    actor("I", {
      template: { id: "T" },
      transform: SceneTransform.create({ position: { x: 3, y: 0, z: 0 } })
    }),
    actor("R", { template: { id: "rock", scene: LIBRARY_SCENE } })
  ];
}
