// Import Internal Dependencies
import type { Repository } from "../workspace/Repository.ts";
import type { WorkspaceProject } from "../workspace/WorkspaceProject.ts";

// CONSTANTS
const kWorkspaceScope = "@jolly-pixel/";
const kMaintainedScope = "@openally/";
const kMaxListedWorkspaces = 6;
const kHeading = /^## (.+)$/;
const kRow = /^\| \[([^\]]+)\]\([^)]*\) \|[^|]*\|[^|]*\|(.*)\|$/;
const kIntroduction = `# Dependencies

Third-party packages the workspaces need at runtime, peer dependencies included.
Development dependencies are left out, except the ones that ship in an app.

A package used in several places sits in the first section that fits, so anything
outside "Runtime" stays out of exported games.

The section of a row and its "Why" are chosen by hand. After adding or removing a
dependency, run \`pnpm run inventory\`, then move the "Unsorted" rows to their
section and fill in their "Why". To list a development dependency, add its row with
a "Why" and run the command again.`;
const kUnsorted = "Unsorted";
const kMaintained = "OpenAlly";
const kSections = new Map([
  ["Runtime", "Ships in exported games."],
  ["Authoring", "Used by the studio, its editors or the desktop app."],
  ["Backend", "Used by the server, including the one that runs in the browser offline."],
  ["Golem", "Connects AI agents to a studio."],
  ["Tooling", "Used to develop, test or measure the project."]
]);

interface WrittenRow {
  section: string;
  reason: string;
}

type Dependents = [name: string, workspaces: WorkspaceProject[]];

export class DependencyInventory {
  static readonly fileName = "DEPENDENCIES.md";

  readonly #repository: Repository;
  readonly #written: string;
  readonly #rows = new Map<string, WrittenRow>();

  constructor(
    repository: Repository
  ) {
    this.#repository = repository;
    this.#written = repository.read(DependencyInventory.fileName) ?? "";

    let section = kUnsorted;
    for (const line of this.#written.split("\n")) {
      section = kHeading.exec(line)?.[1] ?? section;
      const row = kRow.exec(line);
      if (row !== null) {
        this.#rows.set(row[1], {
          section,
          reason: row[2].trim()
        });
      }
    }
  }

  * problems(): IterableIterator<string> {
    if (this.toMarkdown() !== this.#written) {
      yield "DEPENDENCIES.md is out of date: run \"pnpm run inventory\"";
    }
    for (const [name] of this.#dependents()) {
      if (this.#findSection(name) === kUnsorted) {
        yield `DEPENDENCIES.md: move ${name} to the section it belongs to`;
      }
      if (!this.#rows.get(name)?.reason) {
        yield `DEPENDENCIES.md: fill in the "Why" cell of ${name}`;
      }
    }
  }

  toMarkdown(): string {
    const sections = Map.groupBy(
      this.#dependents(),
      ([name]) => this.#findSection(name)
    );
    const unsorted = sections.get(kUnsorted);

    return [
      kIntroduction,
      ...unsorted ? [this.#section(kUnsorted, "Not placed yet.", unsorted)] : [],
      ...Array.from(
        kSections,
        ([title, summary]) => this.#section(title, summary, sections.get(title))
      ),
      this.#section(kMaintained, "Maintained by us.", sections.get(kMaintained))
    ].join("\n\n") + "\n";
  }

  #findSection(
    name: string
  ): string {
    if (name.startsWith(kMaintainedScope)) {
      return kMaintained;
    }
    const section = this.#rows.get(name)?.section ?? kUnsorted;

    return kSections.has(section) ? section : kUnsorted;
  }

  #dependents(): Dependents[] {
    const runtime = new Map<string, WorkspaceProject[]>();
    const development = new Map<string, WorkspaceProject[]>();
    const internal = new Set(this.#repository.workspaces.map(({ manifest }) => manifest.name));

    for (const workspace of this.#repository.workspaces) {
      const { manifest } = workspace;
      const required = new Set(Object.keys({
        ...manifest.dependencies,
        ...manifest.optionalDependencies,
        ...manifest.peerDependencies
      }));
      for (const name of required) {
        if (!internal.has(name)) {
          runtime.set(name, [...runtime.get(name) ?? [], workspace]);
        }
      }
      for (const name of Object.keys(manifest.devDependencies ?? {})) {
        if (!internal.has(name) && this.#rows.get(name)?.reason) {
          development.set(name, [...development.get(name) ?? [], workspace]);
        }
      }
    }

    return [...new Map([...development, ...runtime])].sort(
      ([left], [right]) => left.localeCompare(right, "en")
    );
  }

  #section(
    title: string,
    summary: string,
    dependents: Dependents[] = []
  ): string {
    return [
      `## ${title}`,
      "",
      summary,
      "",
      "| Package | License | Used by | Why |",
      "| --- | --- | --- | --- |",
      ...dependents.map(([name, workspaces]) => {
        const [{ relativePath }] = workspaces;
        const installed = this.#repository.read(`${relativePath}/node_modules/${name}/package.json`);
        if (installed === null) {
          throw new Error(`${name} is not installed in ${relativePath}: run "pnpm install"`);
        }
        const { license } = JSON.parse(installed);
        const usedBy = workspaces.length > kMaxListedWorkspaces ?
          `${workspaces.length} workspaces` :
          workspaces
            .map(({ manifest }) => manifest.name.replace(kWorkspaceScope, ""))
            .sort((left, right) => left.localeCompare(right, "en"))
            .join(", ");
        const cells = [
          `[${name}](https://www.npmjs.com/package/${name})`,
          license ?? "unknown",
          usedBy,
          this.#rows.get(name)?.reason ?? ""
        ];

        return `| ${cells.join(" | ")} |`;
      })
    ].join("\n");
  }
}
