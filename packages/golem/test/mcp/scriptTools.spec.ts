// Import Node.js Dependencies
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  SCRIPT_OUTPUT_MAX_LENGTH,
  type ScriptRun
} from "#src/mcp/ScriptRunner.ts";
import { McpAgent } from "../helpers/McpAgent.ts";
import { STUDIO_SUITE } from "../helpers/ServedStudio.ts";

// CONSTANTS
const kEnvScript = `
  const { JOLLY_STUDIO_URL, JOLLY_GOLEM_TOKEN, JOLLY_PROJECT } = process.env;
  const env = [JOLLY_STUDIO_URL, JOLLY_GOLEM_TOKEN, JOLLY_PROJECT];
  console.log(JSON.stringify({ env, cwd: process.cwd(), args: process.argv.slice(2) }));
  process.stderr.write("x".repeat(${SCRIPT_OUTPUT_MAX_LENGTH}) + "end");
  process.exitCode = 3;
`;

test("script_run runs its folder's scripts only, with the golem's token", STUDIO_SUITE, async(t) => {
  const root = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "golem-scripts-")));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const scriptsDir = path.join(root, "local");
  await fs.mkdir(path.join(scriptsDir, "folder.mjs"), { recursive: true });
  await fs.mkdir(path.join(root, "outside"));
  await fs.writeFile(path.join(root, "outside", "script.mjs"), "");
  await fs.writeFile(path.join(scriptsDir, "env.mjs"), kEnvScript);
  await fs.writeFile(path.join(scriptsDir, "forever.mjs"), "setInterval(() => {}, 1_000);");
  await fs.writeFile(path.join(scriptsDir, "notes.txt"), "");
  await fs.symlink(path.join(root, "outside"), path.join(scriptsDir, "linked"), "junction");
  await using agent = await McpAgent.withoutStudio({ scriptsDir, projectRoot: root });

  const args = ["--size", "32"];
  const { stdout, stderr, ...ended } = await agent.call<ScriptRun>("script_run", {
    script: "env.mjs",
    args
  });
  assert.deepEqual(ended, { exitCode: 3, timedOut: false });
  assert.deepEqual(JSON.parse(stdout), {
    env: ["http://127.0.0.1:9/", "any", root],
    cwd: scriptsDir,
    args
  });
  assert.equal(stderr, `${"x".repeat(SCRIPT_OUTPUT_MAX_LENGTH - 3)}end`);

  assert.partialDeepStrictEqual(
    await agent.call("script_run", { script: "forever.mjs", timeoutMs: 300 }),
    { exitCode: null, timedOut: true }
  );
  for (const [script, reason] of [
    ["../outside/script.mjs", /is outside it/],
    ["../outside/missing.mjs", /is outside it/],
    [path.join(root, "outside", "script.mjs"), /is outside it/],
    ["linked/script.mjs", /is outside it/],
    ["notes.txt", /is no \.ts, .* file/],
    ["folder.mjs", /is no \.ts, .* file/]
  ] as const) {
    assert.match(await agent.error("script_run", { script }), reason, script);
  }
});
