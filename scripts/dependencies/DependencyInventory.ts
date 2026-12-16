// Import Node.js Dependencies
import fs from "node:fs";
import path from "node:path";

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

export interface DependentWorkspace {
  directory: string;
  manifest: {
    name: string;
    dependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
    optionalDependencies?: Record<string, string>;
    peerDependencies?: Record<string, string>;
  };
}

interface WrittenRow {
  section: string;
  reason: string;
}

type Dependents = [name: string, workspaces: DependentWorkspace[]];

export class DependencyInventory {
  readonly #workspaces: DependentWorkspace[];
  readonly #written: string;
  readonly #rows: Map<string, WrittenRow>;

  constructor(
    workspaces: Iterable<DependentWorkspace>,
    written: string
  ) {
    this.#workspaces = [...workspaces];
    this.#written = written.replaceAll("\r\n", "\n");
    this.#rows = new Map();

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
    const runtime = new Map<string, DependentWorkspace[]>();
    const development = new Map<string, DependentWorkspace[]>();
    const internal = new Set(this.#workspaces.map(({ manifest }) => manifest.name));

    for (const workspace of this.#workspaces) {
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
        const cells = [
          `[${name}](https://www.npmjs.com/package/${name})`,
          installedLicense(name, workspaces[0].directory),
          usedBy(workspaces),
          this.#rows.get(name)?.reason ?? ""
        ];

        return `| ${cells.join(" | ")} |`;
      })
    ].join("\n");
  }
}

function installedLicense(
  name: string,
  directory: string
): string {
  const file = path.join(directory, "node_modules", name, "package.json");
  if (!fs.existsSync(file)) {
    throw new Error(`${name} is not installed in ${directory}: run "pnpm install"`);
  }

  return JSON.parse(fs.readFileSync(file, "utf8")).license ?? "unknown";
}

function usedBy(
  workspaces: DependentWorkspace[]
): string {
  return workspaces.length > kMaxListedWorkspaces ?
    `${workspaces.length} workspaces` :
    workspaces
      .map(({ manifest }) => manifest.name.replace(kWorkspaceScope, ""))
      .sort((left, right) => left.localeCompare(right, "en"))
      .join(", ");
}
