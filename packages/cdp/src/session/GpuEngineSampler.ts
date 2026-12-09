// Import Node.js Dependencies
import {
  spawn,
  type ChildProcessByStdio
} from "node:child_process";
import { createInterface } from "node:readline";
import type { Readable } from "node:stream";
import { setTimeout } from "node:timers/promises";

// Import Internal Dependencies
import {
  GpuEngineSamples,
  type GpuEngineUsage
} from "./GpuEngineSamples.ts";

// CONSTANTS
const kStartTimeoutMs = 5_000;
const kHeaderAndFirstSample = 2;

type SamplerProcess = ChildProcessByStdio<null, Readable, null>;

export class GpuEngineSampler {
  static async start(
    processIds: readonly number[]
  ): Promise<GpuEngineSampler | null> {
    if (process.platform !== "win32" || processIds.length === 0) {
      return null;
    }

    const sampler = new GpuEngineSampler(spawn(
      "typeperf",
      [
        ...processIds.map((id) => `\\GPU Engine(pid_${id}_*)\\Running Time`),
        "-si",
        "1"
      ],
      { stdio: ["ignore", "pipe", "ignore"] }
    ));
    await Promise.race([
      sampler.#firstSample,
      sampler.#closed,
      setTimeout(kStartTimeoutMs, undefined, { ref: false })
    ]);

    return sampler;
  }

  readonly #child: SamplerProcess;
  readonly #lines: string[] = [];
  readonly #firstSample: Promise<void>;
  readonly #closed: Promise<void>;

  constructor(
    child: SamplerProcess
  ) {
    this.#child = child;
    const firstSample = Promise.withResolvers<void>();
    const closed = Promise.withResolvers<void>();
    this.#firstSample = firstSample.promise;
    this.#closed = closed.promise;
    createInterface({ input: child.stdout }).on("line", (line) => {
      if (!line.startsWith("\"")) {
        return;
      }
      this.#lines.push(line);
      if (this.#lines.length === kHeaderAndFirstSample) {
        firstSample.resolve();
      }
    });
    child.on("close", () => closed.resolve());
    child.on("error", () => closed.resolve());
  }

  async stop(): Promise<GpuEngineUsage | null> {
    this.#child.kill();
    await this.#closed;

    return GpuEngineSamples.parse(this.#lines.join("\n")).usage();
  }
}
