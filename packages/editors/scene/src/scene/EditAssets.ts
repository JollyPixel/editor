// Import Third-party Dependencies
import {
  AssetReference,
  type AssetReferenceData,
  type AssetType
} from "@jolly-pixel/asset";
import type {
  DeclaredMember,
  SceneAssetContext,
  SceneAssetResolver,
  SceneAssetUpdates
} from "@jolly-pixel/asset.scene/contract";
import { SCRIPT_MODULE_ASSET } from "@jolly-pixel/ecs";
import type { LogQueue } from "@jolly-pixel/ui";
import { withTimeout } from "@jolly-pixel/utils";
import { Emitter } from "@openally/emitt";

// Import Internal Dependencies
import type { SceneComponents } from "../components/SceneComponents.ts";
import type {
  SceneAssetSlots,
  SceneEditAssets
} from "../editing/SceneEditing.ts";

// CONSTANTS
const kReadyTimeoutMs = 3_000;

export interface EditAssetsOptions {
  components: Pick<SceneComponents, "assetSource">;
  session: SceneAssetContext;
  slots: Pick<SceneAssetSlots, "canLoad" | "name" | "subscribe">;
  log: Pick<LogQueue, "push">;
}

export type EditAssetsEvents = {
  loaded: (assetId: string) => void;
};

interface TrackedReference {
  reference: AssetReference<unknown>;
  loadable: boolean;
}

export class EditAssets extends Emitter<EditAssetsEvents> implements SceneEditAssets {
  #components: Pick<SceneComponents, "assetSource">;
  #session: SceneAssetContext;
  #slots: Pick<SceneAssetSlots, "canLoad" | "name">;
  #log: Pick<LogQueue, "push">;
  #updates: SceneAssetUpdates = {
    loaded: (assetId) => this.emit("loaded", assetId)
  };
  #resolvers = new Map<string, SceneAssetResolver>();
  #tracked = new Map<string, TrackedReference>();
  #failed = new Set<string>();
  #unsubscribe: () => void;

  constructor(
    options: EditAssetsOptions
  ) {
    super();
    this.#components = options.components;
    this.#session = options.session;
    this.#slots = options.slots;
    this.#log = options.log;
    this.#unsubscribe = options.slots.subscribe(() => this.#recheck());
  }

  resolve<TValue>(
    reference: AssetReferenceData,
    type: AssetType<TValue>
  ): TValue | null {
    return this.#read(
      reference,
      type,
      (resolver) => resolver.resolve(reference) as TValue | null
    );
  }

  gameSignals(
    script: AssetReferenceData
  ): readonly DeclaredMember[] | null {
    return this.#read(
      script,
      SCRIPT_MODULE_ASSET,
      (resolver) => (resolver.gameSignals === undefined ? [] : resolver.gameSignals(script))
    );
  }

  async ready(
    references: Iterable<AssetReferenceData>
  ): Promise<void> {
    const loads = Array.from(
      references,
      async(reference) => this.#resolver(reference.kind).ready?.(reference)
    );
    await withTimeout(
      Promise.allSettled(loads),
      kReadyTimeoutMs,
      "The assets did not load in time."
    ).catch(() => undefined);
  }

  dispose(): void {
    this.#unsubscribe();
    for (const resolver of this.#resolvers.values()) {
      resolver.dispose();
    }
    this.#resolvers.clear();
  }

  #read<TValue>(
    reference: AssetReferenceData,
    type: AssetType<unknown>,
    read: (resolver: SceneAssetResolver) => TValue | null
  ): TValue | null {
    if (!this.#loadable(reference, type)) {
      return null;
    }

    try {
      return read(this.#resolver(type.kind.value));
    }
    catch (error) {
      this.#report(reference, error);

      return null;
    }
  }

  #loadable(
    data: AssetReferenceData,
    type: AssetType<unknown>
  ): boolean {
    if (data.kind !== type.kind.value) {
      return false;
    }

    const key = `${data.kind}:${data.id}`;
    const tracked = this.#tracked.get(key) ?? {
      reference: new AssetReference(data.id, type),
      loadable: false
    };
    tracked.loadable = this.#slots.canLoad(tracked.reference);
    this.#tracked.set(key, tracked);

    return tracked.loadable;
  }

  #recheck(): void {
    for (const tracked of this.#tracked.values()) {
      const loadable = this.#slots.canLoad(tracked.reference);
      if (loadable !== tracked.loadable) {
        tracked.loadable = loadable;
        this.#updates.loaded(tracked.reference.id.value);
      }
    }
  }

  #report(
    reference: AssetReferenceData,
    error: unknown
  ): void {
    const key = `${reference.kind}:${reference.id}`;
    if (this.#failed.has(key)) {
      return;
    }

    this.#failed.add(key);
    const reason = error instanceof Error ? error.message : String(error);
    this.#log.push(
      `"${this.#slots.name(reference)}" could not load: ${reason}`
    );
  }

  #resolver(
    kind: string
  ): SceneAssetResolver {
    let resolver = this.#resolvers.get(kind);
    if (resolver === undefined) {
      const source = this.#components.assetSource(kind);
      if (source === undefined) {
        throw new Error(
          `EditAssets: the scene editor resolves no "${kind}" asset.`
        );
      }
      resolver = source.open(this.#session, this.#updates);
      this.#resolvers.set(kind, resolver);
    }

    return resolver;
  }
}
