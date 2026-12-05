// Import Internal Dependencies
import type { WorkspaceProject } from "../workspace/WorkspaceProject.ts";

export class WorkspaceGraph {
  readonly #projects: Map<string, WorkspaceProject>;
  readonly #reached = new Map<string, Set<string>>();

  constructor(
    projects: Iterable<WorkspaceProject>
  ) {
    this.#projects = new Map(
      Array.from(projects, (project) => [project.manifest.name, project])
    );
  }

  dependencies(
    name: string
  ): ReadonlySet<string> {
    const known = this.#reached.get(name);
    if (known !== undefined) {
      return known;
    }

    const dependencies = new Set<string>();
    this.#reached.set(name, dependencies);

    const manifest = this.#projects.get(name)?.manifest;
    const direct = Object.keys({
      ...manifest?.dependencies,
      ...manifest?.devDependencies
    });
    for (const dependency of direct) {
      if (dependency === name || !this.#projects.has(dependency)) {
        continue;
      }
      dependencies.add(dependency);
      for (const transitive of this.dependencies(dependency)) {
        dependencies.add(transitive);
      }
    }

    return dependencies;
  }

  mostDependentFirst(
    projects: Iterable<WorkspaceProject>
  ): WorkspaceProject[] {
    return Array.from(projects).sort(
      (left, right) => this.dependencies(right.manifest.name).size -
        this.dependencies(left.manifest.name).size
    );
  }
}
