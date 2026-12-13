// Import Node.js Dependencies
import fs from "node:fs/promises";
import path from "node:path";

// CONSTANTS
export const GOLEM_ENTRY = path.join(
  "@jolly-pixel",
  "golem",
  "dist",
  "bin",
  "jolly-golem.js"
);
const kWindows = process.platform === "win32";

export interface GolemLauncherOptions {
  folder: string;
  runtime: string;
  modules: string;
}

export class GolemLauncher {
  readonly file: string;
  readonly scriptsDir: string;

  #runtime: string;
  #modules: string;

  constructor(
    options: GolemLauncherOptions
  ) {
    this.file = path.join(
      options.folder,
      kWindows ? "jolly-golem.cmd" : "jolly-golem"
    );
    this.scriptsDir = path.join(options.folder, "scripts");
    this.#runtime = options.runtime;
    this.#modules = options.modules;
  }

  commandLine(): string {
    return kWindows ? `cmd /c "${this.file}"` : `"${this.file}"`;
  }

  async install(): Promise<void> {
    await fs.mkdir(this.scriptsDir, { recursive: true });
    await fs.writeFile(this.file, this.#script());
    await fs.chmod(this.file, 0o755);

    const link = path.join(this.scriptsDir, "node_modules");
    await fs.unlink(link).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== "ENOENT") {
        throw error;
      }
    });
    await fs.symlink(this.#modules, link, "junction");
  }

  #script(): string {
    const argv = [
      this.#runtime,
      path.join(this.#modules, GOLEM_ENTRY),
      "--scripts",
      this.scriptsDir
    ];

    if (kWindows) {
      const batchArgs = argv.map((value) => `"${value.replaceAll("%", "%%")}"`);

      return [
        "@echo off",
        "set \"ELECTRON_RUN_AS_NODE=1\"",
        `${batchArgs.join(" ")} %*`,
        ""
      ].join("\r\n");
    }

    const shellArgs = argv.map((value) => `'${value.replaceAll("'", "'\\''")}'`);

    return [
      "#!/bin/sh",
      "export ELECTRON_RUN_AS_NODE=1",
      `exec ${shellArgs.join(" ")} "$@"`,
      ""
    ].join("\n");
  }
}
