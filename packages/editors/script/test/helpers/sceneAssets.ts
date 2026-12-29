// Import Node.js Dependencies
import type { TestContext } from "node:test";

// Import Third-party Dependencies
import {
  ScriptDocument,
  TextEdit
} from "@jolly-pixel/asset.script/client";
import type {
  SceneAssetContext,
  SceneAssetUpdates
} from "@jolly-pixel/asset.scene/contract";
import { FakeRoom } from "@jolly-pixel/network/testing";

interface SceneAssetsOptions<T> {
  path: string;
  source: string;
  open: new (session: SceneAssetContext, updates: SceneAssetUpdates) => T;
}

export function sceneAssets<T extends { dispose(): void; }>(
  context: TestContext,
  options: SceneAssetsOptions<T>
) {
  const { path, source, open: Assets } = options;
  context.mock.timers.enable({ apis: ["setTimeout"] });
  const document = new ScriptDocument();
  document.load(source);
  const room = new FakeRoom();
  const leases = { opened: 0, released: 0 };
  const session = {
    assets: {
      open: () => {
        leases.opened++;

        return {
          document,
          room,
          ready: Promise.resolve(),
          release: () => leases.released++
        };
      }
    },
    catalog: {
      record: () => {
        return { path };
      }
    }
  } as unknown as SceneAssetContext;
  let loaded = Promise.withResolvers<void>();
  const assets = new Assets(session, {
    loaded: () => loaded.resolve()
  });
  context.after(() => assets.dispose());

  return {
    assets,
    document,
    leases,
    room,
    edit: (text: string) => document.edit(TextEdit.between(document.text, text)),
    nextLoad: async() => {
      await loaded.promise;
      loaded = Promise.withResolvers<void>();
    }
  };
}
