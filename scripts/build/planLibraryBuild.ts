// Import Internal Dependencies
import { WorkspaceGraph } from "../workspace/WorkspaceGraph.ts";
import type { WorkspaceProject } from "../workspace/WorkspaceProject.ts";

// CONSTANTS
const kTscBuild = /^(?:node \S+\/typescript7\/bin\/)?tsc -b(?: && (?<after>.+))?$/;

export interface PostBuild {
  command: string;
  directory: string;
}

export interface BuildWave {
  directories: string[];
  postBuilds: PostBuild[];
}

export function planLibraryBuild(
  workspaces: Iterable<WorkspaceProject>
): BuildWave[] {
  const projects = [...workspaces];
  const graph = new WorkspaceGraph(projects);
  const postBuilds = new Map<string, PostBuild>();
  let remaining: WorkspaceProject[] = [];
  for (const project of projects) {
    const { name, scripts } = project.manifest;
    const build = scripts?.build ?? "";
    const match = kTscBuild.exec(build);
    if (match === null) {
      if (/\btsc -b\b/.test(build)) {
        throw new Error(
          `${name}: write its build script as "tsc -b" or "tsc -b && <command>", not "${build}"`
        );
      }
      continue;
    }

    remaining.push(project);
    if (match.groups?.after !== undefined) {
      postBuilds.set(name, {
        command: match.groups.after,
        directory: project.directory
      });
    }
  }

  const waves: BuildWave[] = [];
  const waiting = new Set(postBuilds.keys());
  while (remaining.length > 0) {
    const { ready = [], blocked = [] } = Object.groupBy(
      remaining,
      ({ manifest }) => ([...graph.dependencies(manifest.name)].some((name) => waiting.has(name)) ?
        "blocked" :
        "ready")
    );
    if (ready.length === 0) {
      const names = blocked.map(({ manifest }) => manifest.name).join(", ");
      throw new Error(`dependency cycle through a post-build step: ${names}`);
    }

    waves.push({
      directories: ready.map(({ directory }) => directory),
      postBuilds: ready.flatMap(({ manifest }) => postBuilds.get(manifest.name) ?? [])
    });
    for (const { manifest } of ready) {
      waiting.delete(manifest.name);
    }
    remaining = blocked;
  }

  return waves;
}
