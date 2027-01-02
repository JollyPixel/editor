// Import Third-party Dependencies
import {
  InstancePath,
  type Systems
} from "@jolly-pixel/ecs";

// Import Internal Dependencies
import type { SceneTreeReader } from "../tree/SceneTree.ts";

export function linksWithin(
  tree: Pick<SceneTreeReader, "reaches" | "componentOwner" | "findTemplateId">,
  templateId: string | null
): Systems.BindingResolver {
  return (target) => {
    const { kind, id } = target;
    if (!tree.reaches(kind === "actor" ? "actors" : "components", id)) {
      return null;
    }

    const actorId = InstancePath.parse(id)?.instanceId ??
      (kind === "actor" ? id : tree.componentOwner(id)) ??
      null;

    return tree.findTemplateId(actorId) === templateId ? target : null;
  };
}
