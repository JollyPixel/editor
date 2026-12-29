// Import Third-party Dependencies
import { SCENE_COMPONENT_CATEGORIES } from "@jolly-pixel/asset.scene/contract";
import type {
  MenuEntry,
  MenuItem
} from "@jolly-pixel/ui";

// Import Internal Dependencies
import type { SceneComponents } from "../../components/SceneComponents.ts";

// CONSTANTS
const kPrefix = "add-component:";

export type AddComponentAction = `${typeof kPrefix}${string}`;

type MenuComponents = Pick<SceneComponents, "kinds" | "icon" | "picksAssets">;

export function addComponentEntries(
  components: MenuComponents
): MenuEntry<AddComponentAction>[] {
  const byCategory = Map.groupBy(components.kinds, ({ category }) => category);

  return SCENE_COMPONENT_CATEGORIES.flatMap(({ id, label }): MenuEntry<AddComponentAction>[] => {
    const items = (byCategory.get(id) ?? []).map(
      ({ definition: { type }, label: kindLabel }): MenuItem<AddComponentAction> => {
        return {
          id: `${kPrefix}${type}`,
          label: components.picksAssets(type) ? `${kindLabel}…` : kindLabel,
          icon: components.icon(type)
        };
      }
    );
    if (items.length < 2) {
      return items;
    }

    return [{
      id: `category:${id}`,
      label,
      icon: items[0].icon,
      items
    }];
  });
}

export function isAddComponentAction(
  action: string
): action is AddComponentAction {
  return action.startsWith(kPrefix);
}

export function addedComponentType(
  action: AddComponentAction
): string {
  return action.slice(kPrefix.length);
}
