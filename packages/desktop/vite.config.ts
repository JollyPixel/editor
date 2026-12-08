// Import Node.js Dependencies
import { readFileSync } from "node:fs";
import { isBuiltin } from "node:module";
import path from "node:path";

// Import Third-party Dependencies
import {
  defineConfig,
  type EnvironmentOptions
} from "vite";

// CONSTANTS
const kRoot = import.meta.dirname;
const kOut = path.join(kRoot, "dist");
const kBundledStudio = "@jolly-pixel/studio";
const kServerDependencies = new Set(
  Object.keys(
    JSON.parse(readFileSync(path.join(kRoot, "package.json"), "utf8"))
      .dependencies
  )
);
const kBarePackage = /^(@[^/]+\/[^/]+|[^./][^/]*)/;

type External = (id: string) => boolean;

interface NodeTarget {
  entry: string;
  outDir: string;
  fileName: string;
  format: "es" | "cjs";
  external: External;
}

export default defineConfig({
  root: path.join(kRoot, "src", "renderer"),
  base: "./",
  publicDir: false,
  builder: {},
  environments: {
    client: {
      build: {
        outDir: path.join(kOut, "renderer"),
        emptyOutDir: true,
        rolldownOptions: {
          input: {
            connections: path.join(kRoot, "src/renderer/connections/index.html"),
            server: path.join(kRoot, "src/renderer/server/index.html")
          }
        }
      }
    },
    main: nodeEnvironment({
      entry: "src/main/main.ts",
      outDir: "main",
      fileName: "main.js",
      format: "es",
      external: electronOnly
    }),
    preload: nodeEnvironment({
      entry: "src/preload/app.ts",
      outDir: "preload/app",
      fileName: "app.cjs",
      format: "cjs",
      external: electronOnly
    }),
    studioPreload: nodeEnvironment({
      entry: "src/preload/studio.ts",
      outDir: "preload/studio",
      fileName: "studio.cjs",
      format: "cjs",
      external: electronOnly
    }),
    server: nodeEnvironment({
      entry: "src/server/main.ts",
      outDir: "server",
      fileName: "main.mjs",
      format: "es",
      external: serverDependency
    })
  }
});

function nodeEnvironment(
  target: NodeTarget
): EnvironmentOptions {
  return {
    consumer: "server",
    resolve: {
      noExternal: true
    },
    build: {
      outDir: path.join(kOut, target.outDir),
      emptyOutDir: true,
      minify: false,
      rolldownOptions: {
        input: path.join(kRoot, target.entry),
        external: (id, _importer, isResolved) => !isResolved &&
          target.external(id),
        output: {
          format: target.format,
          entryFileNames: target.fileName,
          codeSplitting: false
        }
      }
    }
  };
}

function electronOnly(
  id: string
): boolean {
  return id === "electron" || isBuiltin(id);
}

function serverDependency(
  id: string
): boolean {
  if (isBuiltin(id)) {
    return true;
  }
  const name = kBarePackage.exec(id)?.[1];
  if (name === undefined || name === kBundledStudio) {
    return false;
  }
  if (!kServerDependencies.has(name)) {
    throw new Error(
      `The server entry imports "${id}": add "${name}" to the desktop dependencies.`
    );
  }

  return true;
}
