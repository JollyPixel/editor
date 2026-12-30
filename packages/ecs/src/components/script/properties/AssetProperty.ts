// Import Internal Dependencies
import type { AssetPropertyType } from "../ScenePropertyValue.ts";
import type {
  BehaviorProperty,
  PropertySources
} from "./BehaviorProperty.ts";

export class AssetProperty implements BehaviorProperty {
  readonly #type: AssetPropertyType;

  constructor(
    type: AssetPropertyType
  ) {
    this.#type = type;
  }

  read(
    { slot, assets, assetTypes }: PropertySources
  ): unknown {
    const assetType = assetTypes[this.#type];

    return assetType === undefined ? undefined : assets.resolveSlot(slot, assetType);
  }

  resolve(
    value: unknown
  ): unknown {
    return value ?? null;
  }
}
