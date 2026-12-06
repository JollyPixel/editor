export interface AssetOpenDetail {
  assetId: string;
  tag?: string;
  /**
   * Handed to the asset's editor, which shows what it names.
   */
  reveal?: string;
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
