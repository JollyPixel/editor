// Import Node.js Dependencies
import { spawnSync } from "node:child_process";
import fs from "node:fs/promises";
import { findPackageJSON } from "node:module";
import path from "node:path";
import { parseArgs } from "node:util";

// Import Third-party Dependencies
import { api } from "@electron-forge/core";
import {
  PROJECT_MANIFEST_FILE,
  ProjectManifest
} from "@jolly-pixel/server";

// Import Internal Dependencies
import { GOLEM_ENTRY } from "../src/main/golem/GolemLauncher.ts";

// CONSTANTS
const kRoot = path.join(import.meta.dirname, "..");
const kServer = path.join("out", "resources", "server");
const kModules = path.join(kRoot, kServer, "node_modules");
const kStudio = path.join(kModules, "@jolly-pixel", "studio");

const { values } = parseArgs({
  options: {
    make: { type: "boolean", default: false }
  }
});

await fs.rm(path.join(kRoot, kServer), {
  recursive: true,
  force: true
});
run(`pnpm deploy --filter @jolly-pixel/desktop --prod --node-linker hoisted ${kServer}`);
await requireShellPackages();
await requireGolem();

if (values.make) {
  await api.make({
    dir: kRoot,
    interactive: false
  });
}
else {
  await api.package({
    dir: kRoot,
    interactive: false
  });
}

function run(
  commandLine: string
): void {
  const { status } = spawnSync(commandLine, {
    cwd: kRoot,
    shell: true,
    stdio: "inherit"
  });
  if (status !== 0) {
    throw new Error(`"${commandLine}" exited with code ${status}.`);
  }
}

async function requireShellPackages(): Promise<void> {
  const manifest = ProjectManifest.parse(JSON.parse(
    await fs.readFile(path.join(kStudio, "dist", PROJECT_MANIFEST_FILE), "utf8")
  ));
  const importer = path.join(kStudio, "package.json");
  const missing = [
    ...manifest.editors.map((editor) => editor.package),
    ...manifest.kindPackages.map((kind) => kind.name)
  ].filter((name) => !resolves(name, importer));

  if (missing.length > 0) {
    throw new Error(
      `The deployed server cannot resolve ${missing.join(", ")}: add them to the desktop dependencies.`
    );
  }
}

function resolves(
  name: string,
  importer: string
): boolean {
  try {
    return findPackageJSON(name, importer) !== undefined;
  }
  catch {
    return false;
  }
}

async function requireGolem(): Promise<void> {
  try {
    await fs.access(path.join(kModules, GOLEM_ENTRY));
  }
  catch (error) {
    throw new Error(
      "The deployed server has no golem launcher: build @jolly-pixel/golem first.",
      { cause: error }
    );
  }
}
