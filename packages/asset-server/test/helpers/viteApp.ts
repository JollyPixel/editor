// Import Node.js Dependencies
import fs from "node:fs/promises";
import path from "node:path";

// Import Third-party Dependencies
import {
  build,
  type AliasOptions,
  type Plugin
} from "vite";

// Import Internal Dependencies
import type { TempDirectory } from "./tempDirectory.ts";

export async function bundleApp(
  directory: TempDirectory,
  script: string,
  plugin: Plugin,
  alias: AliasOptions = {}
): Promise<string> {
  await directory.write(
    "app/index.html",
    "<script type=\"module\" src=\"./main.js\"></script>"
  );
  await directory.write("app/main.js", script);

  const outDir = directory.path("app", "out");
  await build({
    root: directory.path("app"),
    configFile: false,
    logLevel: "silent",
    resolve: { alias },
    build: { outDir },
    plugins: [plugin]
  });
  const [bundleFile] = await fs.readdir(path.join(outDir, "assets"));

  return directory.read(`app/out/assets/${bundleFile}`);
}
