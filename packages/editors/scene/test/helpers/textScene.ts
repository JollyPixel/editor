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
import type { SceneAssetContext } from "@jolly-pixel/editor.host/scene";
import type { TextRenderer } from "@jolly-pixel/backend.three";
import { Preferences } from "@jolly-pixel/preferences";

// Import Internal Dependencies
import {
  BUILT_IN_COMPONENTS,
  BUILT_IN_PACKAGE
} from "../../src/components/builtIn/package.ts";
import { SceneComponents } from "../../src/components/SceneComponents.ts";
import { ScenePreview } from "../../src/features/preview/ScenePreview.ts";
import { EditAssets } from "../../src/scene/EditAssets.ts";
import { SceneBinding } from "../../src/scene/SceneBinding.ts";
import { TemplateIsolation } from "../../src/state/TemplateIsolation.ts";
import { createEditWorld } from "./editWorld.ts";
import { createPrefabScenes } from "./prefabScenes.ts";

// CONSTANTS
export const FONT_ID = "font-1";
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

export interface TextSceneOptions {
  fontInCatalog?: boolean;
  fontOpenError?: Error;
}

function textComponent(
  id: string
) {
  return {
    id,
    type: "Text",
    data: {
      text: "A"
    },
    assets: {
      font: {
        kind: "font",
        id: FONT_ID
      }
    }
  };
}

export function createTextScene(
  options: TextSceneOptions = {}
) {
  const document = new SceneDocument();
  document.addActor({
    name: "Title",
    components: [textComponent("title"), textComponent("subtitle")]
  });

  const catalog = new Set<string>(
    options.fontInCatalog === false ? [] : [FONT_ID]
  );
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
        if (options.fontOpenError !== undefined) {
          throw options.fontOpenError;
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

  const components = new SceneComponents([[BUILT_IN_PACKAGE, BUILT_IN_COMPONENTS]]);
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
  const binding = new SceneBinding({
    world: createEditWorld().world,
    document,
    components: components.createDefinitions(),
    assets,
    environment: {
      link: () => undefined
    },
    prefabs: createPrefabScenes().scenes,
    isolation: new TemplateIsolation(document),
    preview: new ScenePreview(new Preferences()),
    sceneId: "level"
  });
  assets.subscribe("loaded", (assetId) => binding.refreshAsset(assetId));

  function changeCatalog(
    change: () => void
  ): void {
    change();
    for (const listener of listeners) {
      listener();
    }
  }

  return {
    binding,
    assets,
    opened,
    released,
    log,
    async loadFont(): Promise<void> {
      font.load(kTypeface);
      ready.resolve();
      await ready.promise;
    },
    deleteFont(): void {
      changeCatalog(() => catalog.delete(FONT_ID));
    },
    restoreFont(): void {
      changeCatalog(() => catalog.add(FONT_ID));
    }
  };
}

export function text(
  binding: SceneBinding,
  id: string
): TextRenderer<unknown> {
  return binding.component(id) as TextRenderer<unknown>;
}
