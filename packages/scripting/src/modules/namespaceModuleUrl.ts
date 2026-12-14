// Import Internal Dependencies
import { javascriptUrl } from "./linkModule.ts";

// CONSTANTS
const kNamespacesKey = Symbol.for("jolly-pixel.modules");
const kUrls = new Map<object, string>();

export function namespaceModuleUrl(
  namespace: object
): string {
  let url = kUrls.get(namespace);
  if (url === undefined) {
    const namespaces = globalNamespaces();
    const key = String(namespaces.size);
    namespaces.set(key, namespace);

    const names = Object.keys(namespace);
    const bindings = names.map((name, index) => `${JSON.stringify(name)}: _${index}`);
    const exported = names.map((name, index) => `_${index} as ${JSON.stringify(name)}`);
    url = javascriptUrl([
      `const module = globalThis[Symbol.for("${kNamespacesKey.description}")].get("${key}");`,
      `const { ${bindings.join(", ")} } = module;`,
      `export { ${exported.join(", ")} };`
    ].join("\n"));
    kUrls.set(namespace, url);
  }

  return url;
}

function globalNamespaces(): Map<string, object> {
  const existing: unknown = Reflect.get(globalThis, kNamespacesKey);
  if (existing instanceof Map) {
    return existing;
  }

  const namespaces = new Map<string, object>();
  Reflect.set(globalThis, kNamespacesKey, namespaces);

  return namespaces;
}
