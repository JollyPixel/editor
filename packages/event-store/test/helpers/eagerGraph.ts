// Import Node.js Dependencies
import { readFileSync } from "node:fs";
import path from "node:path";

// CONSTANTS
const kStaticSpecifier = /^\s*(?:import|export)\s+(?!type\s)(?:[^"';]*?\sfrom\s+)?["']([^"']+)["']/gm;

export function eagerGraph(
  entryPoint: string
): Map<string, string[]> {
  const graph = new Map<string, string[]>();
  const queue = [entryPoint];

  for (let file = queue.pop(); file !== undefined; file = queue.pop()) {
    if (graph.has(file)) {
      continue;
    }

    const source = readFileSync(file, "utf8");
    const specifiers = [
      ...source.matchAll(kStaticSpecifier)
    ].map(([, specifier]) => specifier);
    graph.set(file, specifiers);

    for (const specifier of specifiers) {
      if (specifier.startsWith(".")) {
        queue.push(
          path.resolve(path.dirname(file), specifier)
        );
      }
    }
  }

  return graph;
}
