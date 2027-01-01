// Import Third-party Dependencies
import type { AssetReferenceData } from "@jolly-pixel/asset";
import {
  ScriptOutlineFeed,
  SCRIPT_KIND,
  textDocumentKind,
  type ScriptDocument
} from "@jolly-pixel/asset.script/client";
import type { ScriptModule } from "@jolly-pixel/ecs";
import type { AssetLease } from "@jolly-pixel/asset-server/client";
import type {
  DeclaredMember,
  SceneAssetContext,
  SceneAssetResolver,
  SceneAssetUpdates
} from "@jolly-pixel/asset.scene/contract";
import type { ScriptOutline } from "@jolly-pixel/scripting";

// Import Internal Dependencies
import { LeasedCompilation } from "../compilation/LeasedCompilation.ts";
import { SettledEdits } from "../text/SettledEdits.ts";

// CONSTANTS
export const SCRIPT_DOCUMENT_KIND = textDocumentKind(SCRIPT_KIND);

const kOutlineDelayMs = 400;

interface SceneScriptOptions {
  lease: AssetLease<ScriptDocument>;
  name: () => string;
  changed: () => void;
}

export class SceneScript {
  #options: SceneScriptOptions;
  #feed: ScriptOutlineFeed;
  #compilation: LeasedCompilation<ScriptModule> | null = null;
  #edits: SettledEdits | null = null;
  #disposed = false;

  constructor(
    options: SceneScriptOptions
  ) {
    this.#options = options;
    this.#feed = new ScriptOutlineFeed(options.lease.room);
    this.#feed.on("change", options.changed);
    options.lease.ready.then(
      () => {
        if (this.#disposed) {
          return;
        }

        this.#edits = new SettledEdits(
          options.lease.document,
          kOutlineDelayMs,
          () => this.#feed.request()
        );
        this.#feed.request();
      },
      () => undefined
    );
  }

  get ready(): Promise<void> {
    return this.#options.lease.ready.then(() => this.#feed.answered);
  }

  get outline(): ScriptOutline | null {
    return this.#feed.outline;
  }

  get module(): ScriptModule | null {
    return this.#compilation?.value ?? null;
  }

  compile(): void {
    if (this.#disposed) {
      return;
    }

    const { lease, name, changed } = this.#options;
    this.#compilation ??= new LeasedCompilation({
      lease,
      name,
      changed,
      load: async(source, sourceName) => {
        const { loadScript } = await import("@jolly-pixel/scripting/three");

        return loadScript(source, sourceName);
      },
      failed: (error) => {
        console.warn(`Script "${name()}" kept its last working version in the preview`, error);
      }
    });
  }

  dispose(): void {
    this.#disposed = true;
    this.#edits?.dispose();
    this.#feed.dispose();
    this.#compilation?.dispose();
    this.#options.lease.release();
  }
}

export class SceneScripts implements SceneAssetResolver<SceneScript> {
  #session: SceneAssetContext;
  #updates: SceneAssetUpdates;
  #scripts = new Map<string, SceneScript>();

  constructor(
    session: SceneAssetContext,
    updates: SceneAssetUpdates
  ) {
    this.#session = session;
    this.#updates = updates;
  }

  resolve(
    reference: AssetReferenceData
  ): SceneScript {
    const assetId = reference.id;
    let script = this.#scripts.get(assetId);
    if (script === undefined) {
      script = new SceneScript({
        lease: this.#session.assets.open(SCRIPT_DOCUMENT_KIND, assetId),
        name: () => this.#session.catalog.record(assetId)?.path.toString() ?? assetId,
        changed: () => this.#updates.loaded(assetId)
      });
      this.#scripts.set(assetId, script);
    }

    return script;
  }

  ready(
    reference: AssetReferenceData
  ): Promise<void> {
    return this.resolve(reference).ready;
  }

  gameSignals(
    reference: AssetReferenceData
  ): readonly DeclaredMember[] | null {
    return this.resolve(reference).outline?.signals ?? null;
  }

  dispose(): void {
    for (const script of this.#scripts.values()) {
      script.dispose();
    }
    this.#scripts.clear();
  }
}
