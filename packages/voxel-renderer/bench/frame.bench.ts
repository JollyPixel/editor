// Import Node.js Dependencies
import {
  spawn,
  type ChildProcess
} from "node:child_process";
import { once } from "node:events";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  parseArgs,
  stripVTControlCharacters
} from "node:util";

// Import Third-party Dependencies
import { chromium } from "@playwright/test";

// Import Internal Dependencies
import {
  installGpuPassTimer,
  type FrameRecording,
  type GpuPassTimer,
  type TimedPass
} from "./fixtures/gpuPassTimer.ts";

// CONSTANTS
const kTimerKey = "__frameBench";
const kMeshedTimeout = 180_000;
const kWorkspace = fileURLToPath(new URL("..", import.meta.url));
const kHitchFactor = 1.5;
const kPort = 5180;
const kMaxPassMs = 1000;

const { values } = parseArgs({
  allowNegative: true,
  options: {
    size: { type: "string", default: "1024" },
    seconds: { type: "string", default: "10" },
    warmup: { type: "string", default: "3" },
    runs: { type: "string", default: "3" },
    resolution: { type: "string", default: "1920x1080" },
    flight: { type: "boolean", default: true },
    vsync: { type: "boolean", default: false },
    params: { type: "string", default: "" },
    compare: { type: "string" },
    passes: { type: "string", default: "6" }
  }
});

interface Target {
  name: string;
  server: ChildProcess;
  url: string;
}

interface RunSummary {
  fps: number;
  frameP50: number;
  frameP95: number;
  frameP99: number;
  frameWorst: number;
  hitches: number;
  gpuP50: number;
  gpuP90: number;
  gpuP99: number;
  cpuP50: number;
  cpuP95: number;
  passes: Map<string, PassSummary>;
}

interface TargetRuns {
  readonly target: Target;
  readonly runs: RunSummary[];
}

interface PassSummary {
  perFrame: number;
  medianMs: number;
  draws: number;
}

const [width, height] = values.resolution.split("x").map(Number);
const targets = [await startTarget("current", kWorkspace, kPort)];
if (values.compare) {
  targets.push(
    await startTarget("compare", path.resolve(values.compare), kPort + 1)
  );
}

const results = targets.map((target): TargetRuns => {
  return {
    target,
    runs: []
  };
});
try {
  for (let run = 1; run <= Number(values.runs); run++) {
    for (const { target, runs } of results) {
      const summary = summarize(await record(target));
      runs.push(summary);
      console.log(`run ${run}/${values.runs} ${target.name.padEnd(8)} ${formatRun(summary)}`);
    }
  }
}
finally {
  for (const target of targets) {
    stopServer(target.server);
  }
}

console.log("");
for (const { target, runs } of results) {
  printMedian(target.name, runs);
}
if (results.length === 2) {
  const [current, compare] = results;
  printDelta(current.runs, compare.runs);
}

async function startTarget(
  name: string,
  workspace: string,
  port: number
): Promise<Target> {
  const server = spawn(
    `pnpm exec vite --port ${port} --strictPort`,
    {
      cwd: workspace,
      shell: true,
      stdio: ["ignore", "pipe", "inherit"]
    }
  );
  const listening = new Promise<boolean>((resolve) => {
    server.stdout.on("data", (chunk: Buffer) => {
      if (stripVTControlCharacters(chunk.toString()).includes(`localhost:${port}`)) {
        resolve(true);
      }
    });
    void once(server, "exit").then(() => resolve(false));
  });
  if (!await listening) {
    throw new Error(`The ${name} server exited before listening.`);
  }
  const local = `http://localhost:${port}/`;

  const query = new URLSearchParams(values.params);
  query.set("size", values.size);
  if (values.flight) {
    query.set("flight", "1");
  }

  return {
    name,
    server,
    url: new URL(`noise-world/?${query}`, local).href
  };
}

function stopServer(
  server: ChildProcess
): void {
  if (process.platform === "win32" && server.pid !== undefined) {
    spawn("taskkill", ["/pid", String(server.pid), "/T", "/F"], { stdio: "ignore" });
  }
  else {
    server.kill();
  }
}

async function record(
  target: Target
): Promise<FrameRecording> {
  const browser = await chromium.launch({
    channel: process.env.VOXEL_TEST_BROWSER ?? "chrome",
    headless: false,
    args: [
      "--enable-unsafe-webgpu",
      "--ignore-gpu-blocklist",
      `--window-size=${width},${height}`,
      ...(values.vsync ? [] : ["--disable-gpu-vsync", "--disable-frame-rate-limit"])
    ]
  });
  try {
    const context = await browser.newContext({ viewport: null });
    const page = await context.newPage();
    page.on("pageerror", (error) => console.error(`[${target.name}] ${error.message}`));
    await page.addInitScript(installGpuPassTimer, kTimerKey);
    await page.goto(target.url);
    await page.waitForFunction(
      () => document.documentElement.dataset.meshed === "true",
      undefined,
      { timeout: kMeshedTimeout }
    );
    await page.waitForTimeout(Number(values.warmup) * 1000);

    return await page.evaluate(async([key, seconds]) => {
      const timer = Reflect.get(window, key) as GpuPassTimer;
      timer.start();
      await new Promise((resolve) => {
        setTimeout(resolve, seconds * 1000);
      });

      return timer.stop();
    }, [kTimerKey, Number(values.seconds)] as const);
  }
  finally {
    await browser.close();
  }
}

function summarize(
  recording: FrameRecording
): RunSummary {
  const intervals = [...recording.intervals].sort((a, b) => a - b);
  const elapsed = intervals.reduce((sum, value) => sum + value, 0);
  const median = percentile(intervals, 0.5);

  const frames = new Map<number, number>();
  const passes = new Map<string, TimedPass[]>();
  for (const pass of recording.passes) {
    if (!(pass.ms >= 0 && pass.ms < kMaxPassMs)) {
      continue;
    }
    frames.set(pass.frame, (frames.get(pass.frame) ?? 0) + pass.ms);
    const key = pass.target;
    passes.set(key, [...(passes.get(key) ?? []), pass]);
  }
  const gpu = [...frames.values()].sort((a, b) => a - b);
  const cpu = [...recording.cpu].sort((a, b) => a - b);
  const frameCount = Math.max(frames.size, 1);

  return {
    fps: intervals.length / (elapsed / 1000),
    frameP50: median,
    frameP95: percentile(intervals, 0.95),
    frameP99: percentile(intervals, 0.99),
    frameWorst: intervals.at(-1) ?? 0,
    hitches: intervals.filter((value) => value > median * kHitchFactor).length /
      Math.max(intervals.length, 1),
    gpuP50: percentile(gpu, 0.5),
    gpuP90: percentile(gpu, 0.9),
    gpuP99: percentile(gpu, 0.99),
    cpuP50: percentile(cpu, 0.5),
    cpuP95: percentile(cpu, 0.95),
    passes: new Map([...passes].map(([key, list]) => [key, {
      perFrame: list.reduce((sum, pass) => sum + pass.ms, 0) / frameCount,
      medianMs: percentile(list.map((pass) => pass.ms).sort((a, b) => a - b), 0.5),
      draws: Math.round(list.reduce((sum, pass) => sum + pass.draws, 0) / list.length)
    }]))
  };
}

function percentile(
  sorted: number[],
  rank: number
): number {
  if (sorted.length === 0) {
    return 0;
  }

  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * rank))];
}

function formatRun(
  summary: RunSummary
): string {
  return [
    `${summary.fps.toFixed(1)} fps`,
    `frame p50 ${ms(summary.frameP50)} p95 ${ms(summary.frameP95)}`,
    `p99 ${ms(summary.frameP99)} worst ${ms(summary.frameWorst)}`,
    `hitches ${(summary.hitches * 100).toFixed(1)}%`,
    `| gpu p50 ${ms(summary.gpuP50)} p90 ${ms(summary.gpuP90)} p99 ${ms(summary.gpuP99)}`,
    `| cpu p50 ${ms(summary.cpuP50)} p95 ${ms(summary.cpuP95)}`
  ].join(" ");
}

function printMedian(
  name: string,
  runs: RunSummary[]
): void {
  function pick(
    field: keyof Omit<RunSummary, "passes">
  ): number {
    return percentile(runs.map((run) => run[field]).sort((a, b) => a - b), 0.5);
  }

  console.log(`${name} (median of ${runs.length} runs)`);
  console.log(`  ${formatRun({
    fps: pick("fps"),
    frameP50: pick("frameP50"),
    frameP95: pick("frameP95"),
    frameP99: pick("frameP99"),
    frameWorst: pick("frameWorst"),
    hitches: pick("hitches"),
    gpuP50: pick("gpuP50"),
    gpuP90: pick("gpuP90"),
    gpuP99: pick("gpuP99"),
    cpuP50: pick("cpuP50"),
    cpuP95: pick("cpuP95"),
    passes: new Map()
  })}`);

  const last = runs.at(-1);
  if (last === undefined) {
    return;
  }
  const top = [...last.passes]
    .sort((a, b) => b[1].perFrame - a[1].perFrame)
    .slice(0, Number(values.passes));
  for (const [target, pass] of top) {
    console.log(
      `  ${ms(pass.perFrame)}/frame  median ${ms(pass.medianMs)}  ` +
      `${String(pass.draws).padStart(4)} draws  ${target}`
    );
  }
}

function printDelta(
  current: RunSummary[],
  compare: RunSummary[]
): void {
  const fields = [
    "frameP50",
    "frameP95",
    "frameP99",
    "gpuP50",
    "gpuP90",
    "gpuP99",
    "cpuP50",
    "cpuP95"
  ] as const;
  const deltas = fields.map((field) => {
    const now = percentile(current.map((run) => run[field]).sort((a, b) => a - b), 0.5);
    const before = percentile(compare.map((run) => run[field]).sort((a, b) => a - b), 0.5);

    return `${field} ${before > 0 ? (((now - before) / before) * 100).toFixed(1) : "n/a"}%`;
  });
  console.log(`\ncurrent vs compare: ${deltas.join("  ")}`);
}

function ms(
  value: number
): string {
  return `${value.toFixed(2)}ms`;
}
