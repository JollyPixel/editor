// Import Node.js Dependencies
import { spawn } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { text } from "node:stream/consumers";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

// Import Third-party Dependencies
import { Mutex } from "@openally/mutex";

// Import Internal Dependencies
import { ROOT_DIR } from "../workspace/root.ts";
import { WorkspaceProject } from "../workspace/WorkspaceProject.ts";
import {
  WorkspaceTimings,
  type TestRecord
} from "./WorkspaceTimings.ts";

// CONSTANTS
const kReporter = pathToFileURL(path.join(import.meta.dirname, "reporter.ts")).href;
const kReportFile = path.join(ROOT_DIR, ".cache", "test-timings.json");
const kLingerMs = 500;
const kLabelWidth = 34;
const kCellWidth = 10;

async function measure(
  project: WorkspaceProject,
  folder: string,
  mutex: Mutex
): Promise<WorkspaceTimings> {
  using _ = await mutex.acquire();

  const output = path.join(folder, `${project.relativePath.replaceAll("/", "-")}.jsonl`);
  fs.writeFileSync(output, "");
  const startedAt = performance.timeOrigin + performance.now();
  const child = spawn("pnpm run test-only", {
    cwd: project.directory,
    shell: true,
    stdio: ["ignore", "pipe", "pipe"],
    env: {
      ...process.env,
      JOLLY_TEST_TIMINGS: output,
      NODE_OPTIONS: `${process.env.NODE_OPTIONS ?? ""} --test-reporter=${kReporter}`.trim()
    }
  });
  const [stdout, stderr, [exitCode]] = await Promise.all([
    text(child.stdout),
    text(child.stderr),
    once(child, "close")
  ]);
  const endedAt = performance.timeOrigin + performance.now();
  if (exitCode !== 0) {
    console.error(`\n${project.relativePath} failed\n${stdout}${stderr}`);
  }

  const records: TestRecord[] = fs.readFileSync(output, "utf8")
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line));

  return new WorkspaceTimings({
    workspace: project.relativePath,
    startedAt,
    endedAt,
    exitCode,
    records
  });
}

function row(
  label: string,
  cells: (string | number)[]
): string {
  return label.padEnd(kLabelWidth) +
    cells.map((cell) => String(cell).padStart(kCellWidth)).join("");
}

function seconds(
  durationMs: number
): string {
  return (durationMs / 1_000).toFixed(1);
}

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    slow: {
      type: "string",
      default: "10"
    },
    top: {
      type: "string",
      default: "40"
    },
    concurrency: {
      type: "string",
      default: "4"
    }
  }
});
const slowMs = Number(values.slow);
const top = Number(values.top);
const concurrency = Number(values.concurrency);
if (!(slowMs >= 0) || !(top >= 0) || !(concurrency >= 1)) {
  throw new Error("--slow and --top take a positive number, --concurrency at least 1");
}

const projects = WorkspaceProject.all().filter(
  ({ manifest, relativePath }) => manifest.scripts?.["test-only"] !== undefined && (
    positionals.length === 0 ||
    positionals.includes(relativePath) ||
    positionals.includes(manifest.name)
  )
);
if (projects.length === 0) {
  throw new Error(`no workspace with a test-only script matches ${positionals.join(", ")}`);
}

const folder = fs.mkdtempSync(path.join(os.tmpdir(), "jolly-timings-"));
const mutex = new Mutex({ concurrency });
const startedAt = performance.timeOrigin + performance.now();
const timings = await Promise.all(
  projects.map((project) => measure(project, folder, mutex))
);
const wallMs = performance.timeOrigin + performance.now() - startedAt;
fs.rmSync(folder, {
  recursive: true,
  force: true
});
timings.sort((left, right) => right.wallMs - left.wallMs);

const workspaces = timings.map((timing) => {
  return {
    workspace: timing.workspace,
    wallMs: timing.wallMs,
    startupMs: Math.round(timing.startupMs),
    lingerMs: Math.round(timing.lingerMs),
    tests: timing.tests.length,
    slowTests: timing.slowerThan(slowMs),
    lingeringFiles: timing.lingeringFiles(kLingerMs)
  };
});
fs.mkdirSync(path.dirname(kReportFile), { recursive: true });
fs.writeFileSync(kReportFile, JSON.stringify({ wallMs, concurrency, slowMs, workspaces }, null, 2));

console.log(row("Workspace (seconds)", ["Wall", "Startup", "Linger", "Tests", `>${slowMs} ms`]));
for (const { workspace, slowTests, tests, ...durations } of workspaces) {
  console.log(row(workspace, [
    seconds(durations.wallMs),
    seconds(durations.startupMs),
    seconds(durations.lingerMs),
    tests,
    slowTests.length
  ]));
}

const lingering = workspaces.flatMap(({ lingeringFiles }) => lingeringFiles)
  .sort((left, right) => right.lingerMs - left.lingerMs);
if (lingering.length > 0) {
  console.log("\nFiles still running after their last test (seconds)");
  for (const { file, lingerMs } of lingering) {
    console.log(`${seconds(lingerMs).padStart(kCellWidth)}  ${file}`);
  }
}

const slow = workspaces.flatMap(({ slowTests }) => slowTests)
  .sort((left, right) => right.durationMs - left.durationMs);
console.log(`\nSlowest tests (ms), ${Math.min(top, slow.length)} of ${slow.length} over ${slowMs} ms`);
for (const { file, name, durationMs } of slow.slice(0, top)) {
  console.log(`${durationMs.toFixed(0).padStart(kCellWidth)}  ${file}  ${name}`);
}

console.log(`\n${projects.length} workspaces in ${seconds(wallMs)} s, ${concurrency} at a time`);
console.log(`Every slow test is in ${path.relative(ROOT_DIR, kReportFile)}`);
if (timings.some(({ exitCode }) => exitCode !== 0)) {
  process.exitCode = 1;
}
