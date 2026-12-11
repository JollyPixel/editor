// Import Node.js Dependencies
import fs from "node:fs/promises";
import path from "node:path";

// Import Third-party Dependencies
import {
  normalizePath,
  type Plugin,
  type Rolldown
} from "vite";

// CONSTANTS
export const COMPILE_HINT = "//# allFunctionsCalledOnLoad";
const kMinHintedShare = 0.5;

export interface CompileHintsOptions {
  modules: Iterable<RegExp>;
}

interface SourceMap {
  mappings: string;
}

export function compileHints(
  options: CompileHintsOptions
): Plugin {
  const patterns = [...options.modules];

  return {
    name: "studio-compile-hints",
    apply: "build",
    augmentChunkHash(chunk) {
      return isMostlyFrom(chunk, patterns) ? COMPILE_HINT : undefined;
    },
    writeBundle: {
      order: "pre",
      sequential: true,
      async handler(output, bundle) {
        const directory = output.dir;
        if (directory === undefined) {
          return;
        }

        const hinted = Object.values(bundle)
          .filter((item): item is Rolldown.OutputChunk => item.type === "chunk")
          .filter((chunk) => isMostlyFrom(chunk, patterns));
        await Promise.all(
          hinted.map((chunk) => hint(directory, chunk))
        );
      }
    }
  };
}

function isMostlyFrom(
  chunk: Pick<Rolldown.RenderedChunk, "modules">,
  patterns: RegExp[]
): boolean {
  let matched = 0;
  let total = 0;
  for (const [id, module] of Object.entries(chunk.modules)) {
    total += module.renderedLength;
    const file = normalizePath(id);
    if (patterns.some((pattern) => pattern.test(file))) {
      matched += module.renderedLength;
    }
  }

  return total > 0 && matched >= total * kMinHintedShare;
}

async function hint(
  directory: string,
  chunk: Rolldown.OutputChunk
): Promise<void> {
  const file = path.join(directory, chunk.fileName);
  await fs.writeFile(file, `${COMPILE_HINT}\n${await fs.readFile(file, "utf8")}`);
  if (chunk.sourcemapFileName === null) {
    return;
  }

  const mapFile = path.join(directory, chunk.sourcemapFileName);
  const map: SourceMap = JSON.parse(await fs.readFile(mapFile, "utf8"));
  await fs.writeFile(mapFile, JSON.stringify({
    ...map,
    mappings: `;${map.mappings}`
  }));
}
