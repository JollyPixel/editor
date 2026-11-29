// Import Node.js Dependencies
import path from "node:path";

// Import Third-party Dependencies
import {
  build,
  type Rolldown
} from "vite";

// CONSTANTS
const kHostRoot = path.join(import.meta.dirname, "..", "..");
const kEntryId = "bundle-entry";

export async function bundledModules(
  specifier: string
): Promise<string[]> {
  const result = await build({
    configFile: false,
    logLevel: "silent",
    root: kHostRoot,
    build: {
      write: false,
      minify: false,
      rolldownOptions: {
        input: kEntryId,
        plugins: [
          {
            name: kEntryId,
            resolveId: (id) => (id === kEntryId ? id : null),
            load: (id) => (
              id === kEntryId ? `import "${specifier}";` : null
            )
          }
        ]
      }
    }
  }) as Rolldown.RolldownOutput;

  return result.output
    .flatMap((file) => (file.type === "chunk" ? file.moduleIds : []))
    .map((id) => path.basename(id))
    .sort();
}
