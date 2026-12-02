// Import Node.js Dependencies
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { describe, it } from "node:test";

// Import Internal Dependencies
import { GolemLauncher } from "../../../src/main/golem/GolemLauncher.ts";
import { tempDir } from "../../helpers/tempDir.ts";

// CONSTANTS
const kEchoEntry = [
  "console.log(JSON.stringify({",
  "  args: process.argv.slice(2),",
  "  runAsNode: process.env.ELECTRON_RUN_AS_NODE",
  "}));"
].join("\n");

async function installedModules(
  root: string,
  release: string
): Promise<string> {
  const modules = path.join(root, release, "node_modules");
  const golem = path.join(modules, "@jolly-pixel", "golem");
  await fs.mkdir(path.join(golem, "dist", "bin"), { recursive: true });
  await fs.writeFile(path.join(golem, "package.json"), JSON.stringify({
    name: "@jolly-pixel/golem",
    type: "module",
    exports: "./index.js"
  }));
  await fs.writeFile(
    path.join(golem, "index.js"),
    `export const release = ${JSON.stringify(release)};`
  );
  await fs.writeFile(path.join(golem, "dist", "bin", "jolly-golem.js"), kEchoEntry);

  return modules;
}

function shell(
  commandLine: string
): string {
  const { status, stdout, stderr } = spawnSync(commandLine, {
    shell: true,
    encoding: "utf8"
  });
  assert.equal(status, 0, stderr);

  return stdout;
}

describe("GolemLauncher", () => {
  it("runs golem in the app's runtime from the line the studio prints", async(t) => {
    const root = await tempDir(t, "desktop-golem-");
    const launcher = new GolemLauncher({
      folder: path.join(root, "userData", "golem"),
      runtime: process.execPath,
      modules: await installedModules(root, "app-1.0.0")
    });
    await launcher.install();

    const output = shell(`${launcher.commandLine()} mcp --url http://127.0.0.1:4000/`);

    assert.deepEqual(JSON.parse(output), {
      args: [
        "--scripts",
        launcher.scriptsDir,
        "mcp",
        "--url",
        "http://127.0.0.1:4000/"
      ],
      runAsNode: "1"
    });
  });

  it("lets scripts import golem from the release installed last", async(t) => {
    const root = await tempDir(t, "desktop-golem-");
    const folder = path.join(root, "userData", "golem");
    await new GolemLauncher({
      folder,
      runtime: process.execPath,
      modules: await installedModules(root, "app-1.0.0")
    }).install();
    const updated = new GolemLauncher({
      folder,
      runtime: process.execPath,
      modules: await installedModules(root, "app-1.1.0")
    });
    await updated.install();
    const script = path.join(updated.scriptsDir, "release.mjs");
    await fs.writeFile(
      script,
      "import { release } from \"@jolly-pixel/golem\"; console.log(release);"
    );

    assert.equal(shell(`"${process.execPath}" "${script}"`).trim(), "app-1.1.0");
  });
});
