// Import Node.js Dependencies
import fs from "node:fs/promises";
import path from "node:path";

// Import Third-party Dependencies
import type { Plugin } from "vite";

// CONSTANTS
const kSource = path.join("src", "preferences.ts");
const kFileName = "preferences.json";

interface PreferencesModule {
  default: unknown;
  shared?: unknown;
}

interface EditorPreferencesFile {
  text: string;
  sources: string[];
}

export function createEditorPreferencesPlugin(): Plugin {
  let root = "";

  return {
    name: "asset-server-editor-preferences",
    apply: "build",
    configResolved(config) {
      root = config.root;
    },
    async buildStart() {
      const file = await readEditorPreferences(root);
      for (const source of file.sources) {
        this.addWatchFile(source);
      }
      this.emitFile({
        type: "asset",
        fileName: kFileName,
        source: file.text
      });
    }
  };
}

export async function writeEditorPreferences(
  root: string
): Promise<void> {
  const file = await readEditorPreferences(root);
  const output = path.join(root, "dist", kFileName);
  await fs.mkdir(path.dirname(output), { recursive: true });
  await fs.writeFile(output, file.text);
}

async function readEditorPreferences(
  root: string
): Promise<EditorPreferencesFile> {
  const source = path.join(root, kSource);
  const { runnerImport } = await import("vite");
  const { module, dependencies } = await runnerImport<PreferencesModule>(
    source
  );

  return {
    text: JSON.stringify({
      preferences: [module.default].flat(),
      sharedPreferences: [module.shared ?? []].flat()
    }, null, 2),
    sources: [source, ...dependencies]
  };
}
