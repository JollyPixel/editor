export type AssetOpenPlace = "tab" | "window";

export interface AssetOpenDetail {
  assetId: string;
  tag?: string;
  /**
   * Handed to the asset's editor, which shows what it names.
   */
  reveal?: string;
  /**
   * Handed to the asset's editor, which goes to that person's view.
   */
  joinPeer?: string;
  /**
   * @default "tab"
   */
  place?: AssetOpenPlace;
}

export function assetOpenEvent(
  assetId: string,
  options: Omit<AssetOpenDetail, "assetId"> = {}
): CustomEvent<AssetOpenDetail> {
  return new CustomEvent<AssetOpenDetail>("asset-open", {
    bubbles: true,
    composed: true,
    detail: {
      assetId,
      ...options
    }
  });
}

declare global {
  interface HTMLElementEventMap {
    "asset-open": CustomEvent<AssetOpenDetail>;
  }
}
