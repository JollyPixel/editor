// Import Node.js Dependencies
import fs from "node:fs";
import path from "node:path";

// CONSTANTS
const kChangesetDirectory = ".changeset";
const kMaxSummaryLength = 300;
const kFrontmatter = /^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/;
const kRelease = /^\s*["']?([^"':]+)["']?\s*:\s*(major|minor|patch)\s*$/;
const kReleasedPrivatePackages = new Set(["@jolly-pixel/desktop"]);

export interface ChangesetWorkspace {
  manifest: {
    name?: string;
    private?: boolean;
  };
}

export class Changesets {
  readonly #root: string;
  readonly #released = new Set<string>();
  readonly #private = new Set<string>();

  constructor(
    root: string,
    workspaces: Iterable<ChangesetWorkspace>
  ) {
    this.#root = root;
    for (const { manifest } of workspaces) {
      if (manifest.name !== undefined) {
        const released = !manifest.private ||
          kReleasedPrivatePackages.has(manifest.name);
        (released ? this.#released : this.#private).add(manifest.name);
      }
    }
  }

  * problems(): IterableIterator<string> {
    const directory = path.join(this.#root, kChangesetDirectory);
    if (!fs.existsSync(directory)) {
      return;
    }

    const files = fs.readdirSync(directory)
      .filter((file) => file.endsWith(".md") && file !== "README.md")
      .sort();
    for (const file of files) {
      yield* this.#fileProblems(
        `${kChangesetDirectory}/${file}`,
        fs.readFileSync(path.join(directory, file), "utf8")
      );
    }
  }

  * #fileProblems(
    file: string,
    content: string
  ): IterableIterator<string> {
    const match = content.match(kFrontmatter);
    if (match === null) {
      yield `${file}: missing the --- frontmatter that lists the released packages`;

      return;
    }

    const [, frontmatter, body] = match;
    for (const line of frontmatter.split(/\r?\n/).filter((entry) => entry.trim() !== "")) {
      const name = line.match(kRelease)?.[1].trim();
      if (name === undefined) {
        yield `${file}: "${line.trim()}" is not a "<package>": major|minor|patch release`;
      }
      else if (this.#private.has(name)) {
        yield `${file}: ${name} is private and never released: remove it from the changeset`;
      }
      else if (!this.#released.has(name)) {
        yield `${file}: ${name} is not a workspace package`;
      }
    }

    const summary = body.trim().replace(/\s+/g, " ");
    if (summary.length > kMaxSummaryLength) {
      yield `${file}: the summary has ${summary.length} characters; keep it under about 250 ` +
        "(at most 300), one or two sentences on what an upgrading consumer can do or must change";
    }
  }
}
