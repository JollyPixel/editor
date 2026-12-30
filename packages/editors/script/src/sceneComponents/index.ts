// Import Third-party Dependencies
import { AssetType } from "@jolly-pixel/asset";
import {
  SCRIPT_ASSET,
  SHADER_ASSET,
  SCRIPT_KIND
} from "@jolly-pixel/asset.script/client";
import type {
  SceneComponentKind,
  SceneComponentPackage
} from "@jolly-pixel/asset.scene/contract";
import {
  ScriptDefinition,
  type ScriptData,
  type Systems
} from "@jolly-pixel/ecs";
import type { ScriptOutline } from "@jolly-pixel/scripting";
import {
  SCRIPT_ASSET_TYPES
} from "@jolly-pixel/backend.three";

// Import Internal Dependencies
import {
  SCRIPT_DOCUMENT_KIND,
  type SceneScript,
  SceneScripts
} from "./SceneScripts.ts";
import {
  SHADER_DOCUMENT_KIND,
  SceneShaders
} from "./SceneShaders.ts";
import {
  scriptClassNames,
  scriptForm,
  scriptRequirements,
  scriptSignals
} from "./scriptForm.ts";

type ScriptAssets = {
  script: SceneScript;
};

// CONSTANTS
export const SCENE_SCRIPT_ASSET = new AssetType<SceneScript>(SCRIPT_KIND);

const kRuntimeScript = new ScriptDefinition({}, {
  assetTypes: SCRIPT_ASSET_TYPES
});

const kScript: SceneComponentKind<ScriptData, ScriptAssets> = {
  definition: {
    type: kRuntimeScript.type,
    assets: {
      script: SCENE_SCRIPT_ASSET
    },
    previewable: true,
    parse: (data) => kRuntimeScript.parse(data),
    create: (actor, data, context) => {
      if (!context.preview) {
        return null;
      }

      const script = context.assets.resolve("script");
      script?.compile();
      const module = script?.module ?? null;

      return module === null ? null : kRuntimeScript.createPreview(actor, data, module, context);
    },
    relink: (component, bindings) => kRuntimeScript.relink(component, bindings),
    slotType: (slot, reference) => kRuntimeScript.slotType(slot, reference)
  },
  label: "Script",
  category: "logic",
  form: (data, assets) => scriptForm(data, readOutline(assets)),
  signals: (data, assets) => scriptSignals(data, readOutline(assets)),
  requires: (data, assets) => scriptRequirements(data, readOutline(assets)),
  classNames: (data, assets) => scriptClassNames(data, readOutline(assets)),
  describe: (_data, assets) => {
    return { label: assets.script ?? "Script" };
  }
};

function readOutline(
  assets: Systems.ComponentAssets<ScriptAssets>
): ScriptOutline | null {
  return assets.resolve("script")?.outline ?? null;
}

export const SCENE_COMPONENTS: SceneComponentPackage = {
  components: [kScript],
  assets: [
    {
      descriptor: SCRIPT_ASSET,
      documentKinds: [SCRIPT_DOCUMENT_KIND],
      open: (session, updates) => new SceneScripts(session, updates)
    },
    {
      descriptor: SHADER_ASSET,
      documentKinds: [SHADER_DOCUMENT_KIND],
      open: (session, updates) => new SceneShaders(session, updates)
    }
  ]
};
