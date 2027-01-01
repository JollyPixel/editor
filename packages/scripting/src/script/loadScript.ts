// Import Third-party Dependencies
import type { ScriptModule } from "@jolly-pixel/ecs";

// Import Internal Dependencies
import { buildScript } from "../compiler/build.ts";
import { SourceError } from "../compiler/errors/SourceError.ts";
import { ScriptImportError } from "../imports/errors/ScriptImportError.ts";
import { SCRIPT_IMPORTS } from "../imports/importPolicies.ts";
import { isRelativeSpecifier } from "../imports/ScriptImportPolicy.ts";
import {
  importModule,
  linkModule,
  moduleUrl
} from "../modules/linkModule.ts";
import { namespaceModuleUrl } from "../modules/namespaceModuleUrl.ts";

// CONSTANTS
const kScriptNamespaces = new Map<string, () => Promise<object>>([
  ["@jolly-pixel/ecs", () => import("@jolly-pixel/ecs")],
  ["@jolly-pixel/backend.three", () => import("@jolly-pixel/backend.three")],
  ["@jolly-pixel/asset", () => import("@jolly-pixel/asset")],
  ["@jolly-pixel/controls", () => import("@jolly-pixel/controls")],
  ["@jolly-pixel/loop", () => import("@jolly-pixel/loop")],
  ["@jolly-pixel/math", () => import("@jolly-pixel/math")],
  ["@jolly-pixel/physics", () => import("@jolly-pixel/physics")],
  ["@jolly-pixel/physics/ecs", () => import("@jolly-pixel/physics/ecs")],
  ["three", () => import("three/webgpu")],
  ["three/webgpu", () => import("three/webgpu")],
  ["three/tsl", () => import("three/tsl")]
]);

export async function loadScript(
  source: string,
  name: string
): Promise<ScriptModule> {
  const code = await buildScript(source);
  const linked = await linkModule(code, async(specifier) => {
    const namespace = kScriptNamespaces.get(specifier);
    if (namespace !== undefined) {
      return namespaceModuleUrl(await namespace());
    }
    if (isRelativeSpecifier(specifier)) {
      throw new ScriptImportError(
        `"${specifier}" cannot be imported here: scripts loaded in the page import no other script.`
      );
    }

    throw SCRIPT_IMPORTS.refusal(specifier);
  });
  const sourceUrl = encodeURI(name);
  try {
    return await importModule(moduleUrl(linked, sourceUrl));
  }
  catch (cause) {
    throw SourceError.thrown(cause, sourceUrl);
  }
}
