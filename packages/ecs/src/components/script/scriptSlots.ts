export const SCRIPT_COMPONENT_TYPE = "Script";
export const ASSET_PROPERTY_TYPES = ["Sound"] as const;

// CONSTANTS
const kSlotPrefix = "property:";

export type AssetPropertyType = typeof ASSET_PROPERTY_TYPES[number];

export function scriptPropertySlot(
  property: string
): string {
  return `${kSlotPrefix}${property}`;
}

export function isScriptPropertySlot(
  slot: string
): boolean {
  return slot.startsWith(kSlotPrefix);
}
