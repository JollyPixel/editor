// Import Node.js Dependencies
import { spawn } from "node:child_process";
import { once } from "node:events";

// Import Internal Dependencies
import { TSC_PATH } from "../typescript/tsc.ts";
import { WorkspaceProject } from "../workspace/WorkspaceProject.ts";

// CONSTANTS
const kTscBuild = /^(?:node \S+\/typescript7\/bin\/)?tsc -b(?: && (?<after>.+))?$/;

interface Library {
  project: WorkspaceProject;
  after: string | undefined;
}

async function exitCode(
  command: string,
  args: readonly string[],
  cwd?: string
): Promise<number> {
  const child = spawn(command, args, {
    cwd,
    shell: cwd !== undefined,
    stdio: "inherit"
  });
  const [code] = await once(child, "close");

  return code ?? 1;
}

function afterStep(
  project: WorkspaceProject
): string | undefined {
  return kTscBuild.exec(project.manifest.scripts?.build ?? "")?.groups?.after;
}

function workspaceDependencies(
  project: WorkspaceProject
): string[] {
  return Object.entries({
    ...project.manifest.dependencies,
    ...project.manifest.devDependencies
  })
    .filter(([, specifier]) => specifier.startsWith("workspace:"))
    .map(([name]) => name);
}

const projects = new Map(
  WorkspaceProject.all().map((project) => [project.manifest.name, project])
);
const waves = new Map<string, number>();

function buildWave(
  project: WorkspaceProject
): number {
  const known = waves.get(project.manifest.name);
  if (known !== undefined) {
    return known;
  }

  let wave = 0;
  for (const name of workspaceDependencies(project)) {
    const dependency = projects.get(name);
    if (dependency !== undefined) {
      const step = afterStep(dependency) === undefined ? 0 : 1;
      wave = Math.max(wave, buildWave(dependency) + step);
    }
  }
  waves.set(project.manifest.name, wave);

  return wave;
}

const libraryWaves: Library[][] = [];
for (const project of projects.values()) {
  if (!kTscBuild.test(project.manifest.scripts?.build ?? "")) {
    continue;
  }

  const wave = buildWave(project);
  libraryWaves[wave] ??= [];
  libraryWaves[wave].push({
    project,
    after: afterStep(project)
  });
}

process.exitCode = 0;
for (const libraries of libraryWaves) {
  if (process.exitCode !== 0) {
    break;
  }
  if (libraries === undefined) {
    continue;
  }

  process.exitCode = await exitCode(process.execPath, [
    TSC_PATH,
    "-b",
    ...libraries.map(({ project }) => project.directory)
  ]);
  for (const { project, after } of libraries) {
    if (process.exitCode !== 0) {
      break;
    }
    if (after !== undefined) {
      process.exitCode = await exitCode(after, [], project.directory);
    }
  }
}
