// Import Third-party Dependencies
import type { AssetReferenceData } from "@jolly-pixel/asset";

// Import Internal Dependencies
import {
  ASSET_PROPERTY_TYPES,
  type AssetPropertyType
} from "../scriptSlots.ts";
import type {
  BehaviorProperty,
  CapturedAssetSources,
  PropertySources
} from "./BehaviorProperty.ts";

export class AssetProperty implements BehaviorProperty {
  static isType(
    type: unknown
  ): type is AssetPropertyType {
    return ASSET_PROPERTY_TYPES.some((known) => known === type);
  }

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

  captureAsset(
    value: unknown,
    { assetTypes, loaded }: CapturedAssetSources
  ): AssetReferenceData | null | undefined {
    const assetType = assetTypes[this.#type];
    if (assetType === undefined) {
      return undefined;
    }

    return value === null ? null : loaded.findReference(value, assetType)?.toJSON();
  }
}
