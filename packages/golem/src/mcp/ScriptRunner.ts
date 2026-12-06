// Import Node.js Dependencies
import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";

// Import Internal Dependencies
import type { GolemTarget } from "../peer/GolemConnectOptions.ts";

// CONSTANTS
export const SCRIPT_OUTPUT_MAX_LENGTH = 8_000;
export const SCRIPT_TIMEOUT_MS = 120_000;

const kScriptExtensions: ReadonlySet<string> = new Set([
  ".ts",
  ".mts",
  ".cts",
  ".js",
  ".mjs",
  ".cjs"
]);

export interface ScriptRunnerOptions {
  target: GolemTarget;
  /**
   * The folder scripts must live in.
   */
  scriptsDir: string;
}

export interface ScriptRunOptions {
  args?: readonly string[];
  /**
   * @default SCRIPT_TIMEOUT_MS
   */
  timeoutMs?: number;
}

export interface ScriptRun {
  exitCode: number | null;
  timedOut: boolean;
  /**
   * The end of the output when it is longer than `SCRIPT_OUTPUT_MAX_LENGTH`.
   */
  stdout: string;
  stderr: string;
}

export class ScriptRunner {
  readonly scriptsDir: string;

  #target: GolemTarget;

  constructor(
    options: ScriptRunnerOptions
  ) {
    this.scriptsDir = path.resolve(options.scriptsDir);
    this.#target = options.target;
  }

  async run(
    script: string,
    options: ScriptRunOptions = {}
  ): Promise<ScriptRun> {
    const {
      args = [],
      timeoutMs = SCRIPT_TIMEOUT_MS
    } = options;
    const file = await this.#scriptFile(script);

    const child = spawn(process.execPath, [file, ...args], {
      cwd: this.scriptsDir,
      env: {
        ...process.env,
        JOLLY_STUDIO_URL: this.#target.url.href,
        JOLLY_GOLEM_TOKEN: this.#target.token,
        JOLLY_PROJECT: this.#target.projectRoot
      },
      timeout: timeoutMs,
      stdio: ["ignore", "pipe", "pipe"]
    });
    const stdout = new OutputTail();
    const stderr = new OutputTail();
    child.stdout.on("data", (chunk: Buffer) => stdout.push(chunk));
    child.stderr.on("data", (chunk: Buffer) => stderr.push(chunk));

    const exitCode = await new Promise<number | null>((resolve, reject) => {
      child.once("error", reject);
      child.once("close", resolve);
    });

    return {
      exitCode,
      timedOut: child.killed,
      stdout: stdout.text(),
      stderr: stderr.text()
    };
  }

  async #scriptFile(
    script: string
  ): Promise<string> {
    const refuse = (reason: string): TypeError => new TypeError(
      `Scripts run from ${this.scriptsDir}; ${JSON.stringify(script)} ${reason}.`
    );
    if (!isInside(this.scriptsDir, path.resolve(this.scriptsDir, script))) {
      throw refuse("is outside it");
    }

    const root = await fs.realpath(this.scriptsDir);
    const file = await fs.realpath(path.resolve(root, script));
    if (!isInside(root, file)) {
      throw refuse("is outside it");
    }
    if (!kScriptExtensions.has(path.extname(file)) || !(await fs.stat(file)).isFile()) {
      throw refuse(`is no ${[...kScriptExtensions].join(", ")} file`);
    }

    return file;
  }
}

function isInside(
  dir: string,
  file: string
): boolean {
  const relative = path.relative(dir, file);

  return relative !== "" &&
    relative.split(path.sep)[0] !== ".." &&
    !path.isAbsolute(relative);
}

class OutputTail {
  #text = "";

  push(
    chunk: Buffer
  ): void {
    this.#text = (this.#text + chunk.toString("utf-8"))
      .slice(-SCRIPT_OUTPUT_MAX_LENGTH);
  }

  text(): string {
    return this.#text;
  }
}
