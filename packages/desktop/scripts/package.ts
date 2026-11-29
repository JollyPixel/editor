// Import Node.js Dependencies
import { spawnSync } from "node:child_process";
import fs from "node:fs/promises";
import { findPackageJSON } from "node:module";
import path from "node:path";
import process from "node:process";

// Import Third-party Dependencies
import { api } from "@electron-forge/core";
import {
  PROJECT_MANIFEST_FILE,
  ProjectManifest
} from "@jolly-pixel/server";

// CONSTANTS
const kRoot = path.join(import.meta.dirname, "..");
const kServer = path.join("out", "resources", "server");
const kStudio = path.join(kRoot, kServer, "node_modules", "@jolly-pixel", "studio");

const [command] = process.argv.slice(2);
if (command !== "package" && command !== "make") {
  throw new TypeError(`Expected "package" or "make", got "${command}".`);
}

await fs.rm(path.join(kRoot, kServer), {
  recursive: true,
  force: true
});
run(`pnpm deploy --filter @jolly-pixel/desktop --prod --node-linker hoisted ${kServer}`);
await requireShellPackages();

if (command === "make") {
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
