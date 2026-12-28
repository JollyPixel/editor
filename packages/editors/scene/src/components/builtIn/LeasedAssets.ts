// Import Third-party Dependencies
import type { AssetReferenceData } from "@jolly-pixel/asset";
import type { AssetLease } from "@jolly-pixel/asset-server/client";
import type {
  SceneAssetResolver,
  SceneAssetUpdates
} from "@jolly-pixel/asset.scene/contract";

export interface SnapshotSource<TContent> {
  readonly value: TContent | null;
  subscribe(
    event: "reset",
    listener: () => void
  ): () => void;
}

export interface LeasedAssetsOptions<TDocument, TContent, TValue> {
  open(
    assetId: string
  ): AssetLease<TDocument>;
  decode(
    content: TContent
  ): TValue | Promise<TValue>;
  dispose?(
    value: TValue
  ): void;
}

interface LeasedAsset<TDocument, TValue> {
  lease: AssetLease<TDocument>;
  value: TValue | null;
  revision: number;
  unsubscribe: () => void;
}

export class LeasedAssets<
  TDocument extends SnapshotSource<TContent>,
  TContent,
  TValue
> implements SceneAssetResolver<TValue> {
  #updates: SceneAssetUpdates;
  #options: LeasedAssetsOptions<TDocument, TContent, TValue>;
  #assets = new Map<string, LeasedAsset<TDocument, TValue>>();
  #disposed = false;

  constructor(
    updates: SceneAssetUpdates,
    options: LeasedAssetsOptions<TDocument, TContent, TValue>
  ) {
    this.#updates = updates;
    this.#options = options;
  }

  resolve(
    reference: AssetReferenceData
  ): TValue | null {
    return this.#asset(reference.id).value;
  }

  dispose(): void {
    this.#disposed = true;
    for (const { lease, value, unsubscribe } of this.#assets.values()) {
      unsubscribe();
      this.#drop(value);
      lease.release();
    }
    this.#assets.clear();
  }

  #asset(
    assetId: string
  ): LeasedAsset<TDocument, TValue> {
    const known = this.#assets.get(assetId);
    if (known !== undefined) {
      return known;
    }

    const lease = this.#options.open(assetId);
    const asset: LeasedAsset<TDocument, TValue> = {
      lease,
      value: null,
      revision: 0,
      unsubscribe: () => undefined
    };
    this.#assets.set(assetId, asset);
    lease.ready.then(
      () => {
        if (!this.#disposed) {
          asset.unsubscribe = lease.document.subscribe("reset", () => this.#load(assetId, asset));
          this.#load(assetId, asset);
        }
      },
      () => undefined
    );

    return asset;
  }

  #load(
    assetId: string,
    asset: LeasedAsset<TDocument, TValue>
  ): void {
    const content = asset.lease.document.value;
    if (content === null) {
      return;
    }

    const revision = ++asset.revision;
    const settle = (value: TValue): void => {
      if (this.#disposed || revision !== asset.revision) {
        this.#drop(value);

        return;
      }

      const previous = asset.value;
      asset.value = value;
      this.#updates.loaded(assetId);
      this.#drop(previous);
    };
    const decoded = this.#options.decode(content);
    if (decoded instanceof Promise) {
      decoded.then(settle, () => undefined);
    }
    else {
      settle(decoded);
    }
  }

  #drop(
    value: TValue | null
  ): void {
    if (value !== null) {
      this.#options.dispose?.(value);
    }
  }
}
