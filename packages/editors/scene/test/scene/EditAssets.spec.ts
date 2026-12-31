// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";

// Import Third-party Dependencies
import {
  AssetId,
  AssetNotFoundError
} from "@jolly-pixel/asset";
import {
  FontDocument,
  type Typeface
} from "@jolly-pixel/asset.font/client";
import { SceneDocument } from "@jolly-pixel/asset.scene/client";
import type {
  DeclaredMember,
  SceneAssetContext,
  SceneAssetResolver
} from "@jolly-pixel/asset.scene/contract";
import type { TextRenderer } from "@jolly-pixel/backend.three";

// Import Internal Dependencies
import { EditAssets } from "#src/scene/EditAssets.ts";
import { component } from "../helpers/levels.ts";
import { createSceneBinding } from "../helpers/sceneBinding.ts";
import { createSceneComponents } from "../helpers/sceneComponents.ts";

// CONSTANTS
const kFont = { kind: "font", id: "font-1" };
const kTypeface: Typeface = {
  glyphs: {
    A: {
      ha: 700,
      x_min: 0,
      x_max: 600,
      o: "m 0 0 l 0 700 l 600 700 l 600 0 z"
    }
  },
  familyName: "Block",
  ascender: 800,
  descender: -200,
  underlinePosition: -100,
  underlineThickness: 50,
  boundingBox: {
    xMin: 0,
    xMax: 600,
    yMin: -200,
    yMax: 800
  },
  resolution: 1000
};

function createTextScene(
  inCatalog = true,
  openError?: Error
) {
  const document = new SceneDocument();
  document.addActor({
    name: "Title",
    components: ["title", "subtitle"].map((id) => component(id, "Text", { text: "A" }, { font: kFont }))
  });
  const catalog = new Set(inCatalog ? [kFont.id] : []);
  const listeners = new Set<() => void>();
  const font = new FontDocument();
  const ready = Promise.withResolvers<void>();
  const opened: string[] = [];
  const released: string[] = [];
  const log: unknown[] = [];
  const session = {
    assets: {
      open: (_kind: unknown, assetId: string) => {
        if (!catalog.has(assetId)) {
          throw new AssetNotFoundError(new AssetId(assetId));
        }
        if (openError !== undefined) {
          throw openError;
        }
        opened.push(assetId);

        return {
          document: font,
          ready: ready.promise,
          release: () => released.push(assetId)
        };
      }
    }
  } as unknown as SceneAssetContext;
  const components = createSceneComponents();
  const assets = new EditAssets({
    components,
    session,
    slots: {
      canLoad: ({ id }) => catalog.has(id.value),
      name: ({ id }) => `${id}.ttf`,
      subscribe: (listener) => {
        listeners.add(listener);

        return () => listeners.delete(listener);
      }
    },
    log: {
      push: (content) => String(log.push(content))
    }
  });
  const { binding } = createSceneBinding(document, components.createDefinitions(), { assets });
  assets.subscribe("loaded", (assetId) => binding.refreshAsset(assetId));

  return {
    binding,
    assets,
    opened,
    released,
    log,
    text: (id = "title") => binding.component(id) as TextRenderer<unknown>,
    async loadFont(): Promise<void> {
      font.load(kTypeface);
      ready.resolve();
      await ready.promise;
    },
    list(
      listed: boolean
    ): void {
      if (listed) {
        catalog.add(kFont.id);
      }
      else {
        catalog.delete(kFont.id);
      }
      for (const listener of listeners) {
        listener();
      }
    }
  };
}

function createScriptAssets(
  signals: DeclaredMember[]
) {
  const listed = new Set(["signals"]);
  const exported: SceneAssetResolver = {
    resolve: () => null,
    gameSignals: () => signals,
    dispose: () => undefined
  };
  const assets = new EditAssets({
    components: {
      assetSource: (kind) => {
        return {
          descriptor: { kind, label: "Script", extension: ".ts" },
          documentKinds: [],
          open: () => exported
        };
      }
    },
    session: {} as SceneAssetContext,
    slots: {
      canLoad: ({ id }) => listed.has(id.value),
      name: ({ id }) => id,
      subscribe: () => () => undefined
    },
    log: { push: () => "" }
  });

  return { assets, exported, listed };
}

describe("EditAssets", () => {
  test("builds text before its font loads, then rebuilds it with the font until it is deleted", async() => {
    const { loadFont, list, text } = createTextScene();
    assert.equal(text().font, null);

    await loadFont();
    assert.notEqual(text().font, null);
    assert.ok(text().threeMesh.geometry.getAttribute("position").count > 0);

    list(false);
    assert.equal(text().font, null);
  });

  test("leases one font once for every component that draws with it", async() => {
    const { assets, opened, released, loadFont, text } = createTextScene();
    await loadFont();
    assert.equal(text().font, text("subtitle").font);

    assets.dispose();

    assert.deepEqual([opened, released], [[kFont.id], [kFont.id]]);
  });

  test("builds a component without an asset that is gone, and with it once it is back", async() => {
    const { opened, list, loadFont, text } = createTextScene(false);
    assert.equal(text().font, null);
    assert.deepEqual(opened, []);

    list(true);
    await loadFont();

    assert.deepEqual(opened, [kFont.id]);
    assert.notEqual(text().font, null);
  });

  test("reads the signals a script exports, none for a kind without any, until it is gone", () => {
    const alarm = [{ key: "alarm", params: [] }];
    const { assets, exported, listed } = createScriptAssets(alarm);
    const script = { id: "signals", kind: "script" };

    assert.equal(assets.gameSignals(script), alarm);
    exported.gameSignals = undefined;
    assert.deepEqual(assets.gameSignals(script), []);
    listed.clear();
    assert.equal(assets.gameSignals(script), null);
  });

  test("is ready once the assets loaded, failed or took too long", async(context) => {
    context.mock.timers.enable({ apis: ["setTimeout"] });
    const loads = new Map(["loaded", "failed", "slow"].map(
      (id) => [id, Promise.withResolvers<void>()]
    ));
    const assets = new EditAssets({
      components: {
        assetSource: (kind) => (kind === "script" ? {
          descriptor: { kind, label: "Script", extension: ".ts" },
          documentKinds: [],
          open: () => {
            return {
              resolve: () => null,
              ready: async({ id }) => loads.get(id)?.promise,
              dispose: () => undefined
            };
          }
        } : undefined)
      },
      session: {} as SceneAssetContext,
      slots: {
        canLoad: () => true,
        name: ({ id }) => id,
        subscribe: () => () => undefined
      },
      log: { push: () => "" }
    });
    const settled: string[] = [];
    async function wait(
      id: string,
      kind = "script"
    ): Promise<void> {
      await assets.ready([{ id, kind }]);
      settled.push(id);
    }

    await wait("unknown", "nothing");
    const waits = ["loaded", "failed", "slow"].map((id) => wait(id));
    await setImmediate();
    assert.deepEqual(settled, ["unknown"]);

    loads.get("loaded")?.resolve();
    await waits[0];
    loads.get("failed")?.reject(new Error("The script is gone."));
    await waits[1];
    context.mock.timers.tick(2_999);
    await setImmediate();
    assert.deepEqual(settled, ["unknown", "loaded", "failed"]);

    context.mock.timers.tick(1);
    await waits[2];
    assert.deepEqual(settled, ["unknown", "loaded", "failed", "slow"]);
  });

  test("builds the component without its asset and logs once when the asset fails to open", () => {
    const { binding, log, text } = createTextScene(true, new Error("The font file is corrupt."));

    binding.refreshAsset(kFont.id);

    assert.equal(text().font, null);
    assert.deepEqual(log, ["\"font-1.ttf\" could not load: The font file is corrupt."]);
  });
});
