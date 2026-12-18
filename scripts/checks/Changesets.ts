// Import Node.js Dependencies
import path from "node:path";

// Import Internal Dependencies
import type { Repository } from "../workspace/Repository.ts";

// CONSTANTS
const kChangesetDirectory = ".changeset";
const kConfigFile = `${kChangesetDirectory}/config.json`;
const kReadme = `${kChangesetDirectory}/README.md`;
const kMaxSummaryLength = 300;
const kFrontmatter = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/;
const kRelease = /^\s*["']?([^"':]+)["']?\s*:\s*(major|minor|patch)\s*$/;
const kReleasedPrivatePackages = new Set(["@jolly-pixel/desktop"]);

interface ChangesetConfig {
  ignore?: string[];
  privatePackages?: boolean | {
    version?: boolean;
  };
}

export class Changesets {
  readonly #repository: Repository;
  readonly #released = new Set<string>();
  readonly #private = new Set<string>();

  constructor(
    repository: Repository
  ) {
    this.#repository = repository;
    for (const { manifest } of repository.workspaces) {
      const released = !manifest.private ||
        kReleasedPrivatePackages.has(manifest.name);
      (released ? this.#released : this.#private).add(manifest.name);
    }
  }

  * problems(): IterableIterator<string> {
    const config = this.#repository.read(kConfigFile);
    if (config === null) {
      return;
    }

    yield* this.#configProblems(JSON.parse(config));

    const files = this.#repository.files
      .filter((file) => file !== kReadme && path.posix.matchesGlob(file, `${kChangesetDirectory}/*.md`))
      .toSorted();
    for (const file of files) {
      yield* this.#fileProblems(file, this.#repository.read(file) ?? "");
    }
  }

  * #configProblems(
    config: ChangesetConfig
  ): IterableIterator<string> {
    const ignore = config.ignore ?? [];
    function isIgnored(name: string): boolean {
      return ignore.some((pattern) => path.posix.matchesGlob(name, pattern));
    }

    const { privatePackages = false } = config;
    const versionsPrivate = typeof privatePackages === "boolean" ?
      privatePackages :
      privatePackages.version === true;
    if (!versionsPrivate) {
      yield `${kConfigFile}: set "privatePackages": { "version": true, "tag": false } ` +
        `so Changesets versions ${[...kReleasedPrivatePackages].join(", ")}`;
    }

    for (const name of this.#private) {
      if (!isIgnored(name)) {
        yield `${kConfigFile}: ${name} is private and never released: add it to "ignore"`;
      }
    }
    for (const name of kReleasedPrivatePackages) {
      if (isIgnored(name)) {
        yield `${kConfigFile}: ${name} is released: remove it from "ignore"`;
      }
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
    for (const line of frontmatter.split("\n").filter((entry) => entry.trim() !== "")) {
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
