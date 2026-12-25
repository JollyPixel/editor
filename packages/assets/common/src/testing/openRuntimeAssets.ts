// Import Node.js Dependencies
import type { TestContext } from "node:test";

// Import Third-party Dependencies
import {
  AssetCatalog,
  AssetCoordinator,
  AssetLoaderRegistry,
  AssetRecord,
  type AssetLoader,
  type AssetType
} from "@jolly-pixel/asset";
import * as THREE from "three";

export interface RuntimeLoaderDefinition {
  readonly type: AssetType<unknown>;
  create(manager: THREE.LoadingManager): AssetLoader<unknown>;
}

export interface RuntimeAssetFile {
  readonly id: string;
  readonly kind: string;
  readonly path: string;
  readonly content: Uint8Array | object;
}

export interface RuntimeAssets {
  readonly assets: AssetCoordinator;
  readonly requested: readonly string[];
}

export function openRuntimeAssets(
  t: TestContext,
  definitions: Iterable<RuntimeLoaderDefinition>,
  files: readonly RuntimeAssetFile[]
): RuntimeAssets {
  const previous = globalThis.ProgressEvent;
  Object.assign(globalThis, { ProgressEvent: Event });
  t.after(() => {
    globalThis.ProgressEvent = previous;
  });

  const requested: string[] = [];
  const manager = new THREE.LoadingManager().setURLModifier((url) => {
    requested.push(url);
    const content = files.find(({ path }) => path === url)?.content;
    if (content === undefined) {
      throw new Error(`openRuntimeAssets: no file at "${url}"`);
    }
    const bytes = content instanceof Uint8Array ? content : JSON.stringify(content);

    return `data:application/octet-stream;base64,${Buffer.from(bytes).toString("base64")}`;
  });
  const loaders = new AssetLoaderRegistry();
  for (const { type, create } of definitions) {
    loaders.register(type, create(manager));
  }

  return {
    assets: new AssetCoordinator({
      catalog: new AssetCatalog(
        files.map(({ id, kind, path }) => new AssetRecord({ id, kind, path }))
      ),
      loaders
    }),
    requested
  };
}
