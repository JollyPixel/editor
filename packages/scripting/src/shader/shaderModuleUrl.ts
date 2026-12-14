// Import Third-party Dependencies
import * as TSL from "three/tsl";
import * as THREE from "three/webgpu";

// Import Internal Dependencies
import { SHADER_IMPORTS } from "../imports/importPolicies.ts";
import { namespaceModuleUrl } from "../modules/namespaceModuleUrl.ts";

// CONSTANTS
const kShaderNamespaces = new Map<string, object>([
  ["three", THREE],
  ["three/webgpu", THREE],
  ["three/tsl", TSL]
]);

export function shaderModuleUrl(
  specifier: string
): string {
  const namespace = kShaderNamespaces.get(specifier);
  if (namespace === undefined) {
    throw SHADER_IMPORTS.refusal(specifier);
  }

  return namespaceModuleUrl(namespace);
}
