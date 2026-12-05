// Import Node.js Dependencies
import { spawn } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { text } from "node:stream/consumers";
import { parseArgs } from "node:util";

// Import Third-party Dependencies
import { Mutex } from "@openally/mutex";

// Import Internal Dependencies
import { TSC_PATH } from "../typescript/tsc.ts";
import { ROOT_DIR } from "../workspace/root.ts";

// CONSTANTS
const kCheckConfig = path.join(ROOT_DIR, "tsconfig", "check.json");
const kSkippedDirectories = new Set(["node_modules", "dist", "coverage", "public"]);
const kSeparateProjects = new Set(["docs"]);

function extendsCheckConfig(
  configPath: string
): boolean {
  const { extends: parents = [] } = JSON.parse(fs.readFileSync(configPath, "utf8"));

  return [parents].flat().some((parent: string) => {
    if (!parent.startsWith(".")) {
      return false;
    }
    const parentPath = path.resolve(path.dirname(configPath), parent);

    return parentPath === kCheckConfig || extendsCheckConfig(parentPath);
  });
}

function checkConfigs(
  scope: string | undefined
): string[] {
  const cwd = scope === undefined ? ROOT_DIR : path.join(ROOT_DIR, scope);

  return fs.globSync("**/tsconfig.json", {
    cwd,
    exclude: (entry) => {
      const name = path.basename(entry);

      return kSkippedDirectories.has(name) ||
        name.startsWith(".") ||
        (scope === undefined && kSeparateProjects.has(entry));
    }
  })
    .map((config) => path.join(cwd, config))
    .filter(extendsCheckConfig);
}

async function typecheck(
  configPath: string,
  mutex: Mutex
): Promise<boolean> {
  using _ = await mutex.acquire();

  const child = spawn(
    process.execPath,
    [
      TSC_PATH,
      "--noEmit",
      "--singleThreaded",
      "--pretty",
      String(process.stdout.isTTY === true),
      "-p",
      configPath
    ],
    { stdio: ["ignore", "pipe", "inherit"] }
  );
  const [output, [code]] = await Promise.all([
    text(child.stdout),
    once(child, "close")
  ]);
  if (code === 0) {
    return true;
  }

  console.error(`\n${path.relative(ROOT_DIR, configPath)}\n${output}`);

  return false;
}

const mutex = new Mutex({
  concurrency: os.availableParallelism()
});
const { positionals: [scope] } = parseArgs({
  allowPositionals: true
});
const configs = checkConfigs(scope);
const results = await Promise.all(
  configs.map((configPath) => typecheck(configPath, mutex))
);
const failures = results.filter((passed) => !passed).length;
if (failures > 0) {
  console.error(`${failures} of ${configs.length} projects failed to type-check`);
  process.exitCode = 1;
}
