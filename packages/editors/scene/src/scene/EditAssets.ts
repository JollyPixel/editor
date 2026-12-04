// Import Third-party Dependencies
import {
  AssetReference,
  type AssetReferenceData,
  type AssetType
} from "@jolly-pixel/asset";
import type {
  SceneAssetContext,
  SceneAssetResolver,
  SceneAssetUpdates
} from "@jolly-pixel/editor.host/scene";
import type { Systems } from "@jolly-pixel/ecs";
import type { LogQueue } from "@jolly-pixel/ui";
import { Emitter } from "@openally/emitt";

// Import Internal Dependencies
import type { SceneComponents } from "../components/SceneComponents.ts";
import type { SceneAssetSlots } from "../editing/SceneEditing.ts";

export interface EditAssetsOptions {
  components: Pick<SceneComponents, "assetSource">;
  session: SceneAssetContext;
  slots: Pick<SceneAssetSlots, "canLoad" | "name" | "subscribe">;
  log: Pick<LogQueue, "push">;
}

export type EditAssetsEvents = {
  loaded: () => void;
};

interface TrackedReference {
  reference: AssetReference<unknown>;
  loadable: boolean;
}

export class EditAssets extends Emitter<EditAssetsEvents> implements Systems.ComponentAssetResolver {
  #components: Pick<SceneComponents, "assetSource">;
  #session: SceneAssetContext;
  #slots: Pick<SceneAssetSlots, "canLoad" | "name">;
  #log: Pick<LogQueue, "push">;
  #updates: SceneAssetUpdates = {
    loaded: () => this.emit("loaded")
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
    if (!this.#loadable(reference, type)) {
      return null;
    }

    try {
      return this.#resolver(type.kind.value).resolve(reference) as TValue | null;
    }
    catch (error) {
      this.#report(reference, error);

      return null;
    }
  }

  dispose(): void {
    this.#unsubscribe();
    for (const resolver of this.#resolvers.values()) {
      resolver.dispose();
    }
    this.#resolvers.clear();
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
    let changed = false;
    for (const tracked of this.#tracked.values()) {
      const loadable = this.#slots.canLoad(tracked.reference);
      if (loadable !== tracked.loadable) {
        tracked.loadable = loadable;
        changed = true;
      }
    }

    if (changed) {
      this.#updates.loaded();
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
