// Import Node.js Dependencies
import { performance } from "node:perf_hooks";

// Import Third-party Dependencies
import type {
  Browser,
  CDPSession
} from "@playwright/test";

// Import Internal Dependencies
import type { GpuEngineUsage } from "./GpuEngineSamples.ts";
import { GpuEngineSampler } from "./GpuEngineSampler.ts";

// CONSTANTS
const kGpuProcessType = "GPU";

export type ProcessUsageSource = Pick<Browser, "newBrowserCDPSession">;

export interface ProcessUsageRecording {
  elapsedMs: number;
  cpuMs: Record<string, number>;
  gpu: GpuEngineUsage | null;
}

interface ProcessTime {
  type: string;
  cpuTime: number;
}

export class ProcessUsage {
  readonly #cdp: CDPSession;
  readonly #before: Map<number, ProcessTime>;
  readonly #startedAt: number;
  readonly #sampler: GpuEngineSampler | null;

  static async start(
    source: ProcessUsageSource
  ): Promise<ProcessUsage> {
    const cdp = await source.newBrowserCDPSession();
    const gpuProcesses = Array.from(await readProcessTimes(cdp))
      .filter(([, { type }]) => type === kGpuProcessType)
      .map(([id]) => id);
    const sampler = await GpuEngineSampler.start(gpuProcesses);

    return new ProcessUsage(cdp, await readProcessTimes(cdp), sampler);
  }

  constructor(
    cdp: CDPSession,
    before: Map<number, ProcessTime>,
    sampler: GpuEngineSampler | null
  ) {
    this.#cdp = cdp;
    this.#before = before;
    this.#sampler = sampler;
    this.#startedAt = performance.now();
  }

  async stop(): Promise<ProcessUsageRecording> {
    const after = await readProcessTimes(this.#cdp);
    const elapsedMs = performance.now() - this.#startedAt;
    const gpu = await this.#sampler?.stop() ?? null;
    await this.#cdp.detach();

    const cpuMs: Record<string, number> = {};
    for (const [id, { type, cpuTime }] of after) {
      const ran = cpuTime - (this.#before.get(id)?.cpuTime ?? 0);
      cpuMs[type] = (cpuMs[type] ?? 0) + Math.max(0, ran) * 1000;
    }

    return {
      elapsedMs,
      cpuMs,
      gpu
    };
  }
}

async function readProcessTimes(
  cdp: CDPSession
): Promise<Map<number, ProcessTime>> {
  const { processInfo } = await cdp.send("SystemInfo.getProcessInfo");

  return new Map(processInfo.map(({ id, type, cpuTime }) => [id, { type, cpuTime }]));
}
