// Import Node.js Dependencies
import { spawn } from "node:child_process";
import { once } from "node:events";
import os from "node:os";
import path from "node:path";
import { text } from "node:stream/consumers";
import { parseArgs } from "node:util";

// Import Third-party Dependencies
import { Mutex } from "@openally/mutex";

// Import Internal Dependencies
import { ROOT_DIR } from "../workspace/root.ts";
import { TSRS_PATH } from "../workspace/tsrs.ts";
import { findCheckConfigs } from "./findCheckConfigs.ts";

async function typecheck(
  configPath: string,
  mutex: Mutex
): Promise<boolean> {
  using _ = await mutex.acquire();

  const child = spawn(
    process.execPath,
    [
      TSRS_PATH,
      "--noEmit",
      "--composite",
      "false",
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
const { positionals: [folder = ROOT_DIR] } = parseArgs({
  allowPositionals: true
});
const configs = findCheckConfigs(ROOT_DIR, path.resolve(folder));
if (configs.length === 0) {
  throw new Error(`no tsconfig.json under ${path.resolve(folder)}`);
}
const results = await Promise.all(
  configs.map((configPath) => typecheck(configPath, mutex))
);
const failures = results.filter((passed) => !passed).length;
if (failures > 0) {
  console.error(`${failures} of ${configs.length} projects failed to type-check`);
  process.exitCode = 1;
}
