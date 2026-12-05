// Import Node.js Dependencies
import fs from "node:fs";
import path from "node:path";

export class PathCase {
  readonly #root: string;
  readonly #tracked: string[];
  readonly #entries = new Map<string, Set<string> | null>();

  constructor(
    root: string,
    tracked: Iterable<string>
  ) {
    this.#root = root;
    this.#tracked = [...tracked];
  }

  * problems(): IterableIterator<string> {
    yield* this.#collisions();
    yield* this.#unrecordedRenames();
  }

  * #collisions(): IterableIterator<string> {
    const seen = new Map<string, string>();
    for (const file of this.#tracked) {
      const other = seen.get(file.toLowerCase());
      if (other === undefined) {
        seen.set(file.toLowerCase(), file);
      }
      else {
        yield `paths: "${other}" and "${file}" differ only by case and collide on Windows and macOS`;
      }
    }
  }

  * #unrecordedRenames(): IterableIterator<string> {
    const reported = new Set<string>();
    for (const file of this.#tracked) {
      const segments = file.split("/");
      for (let index = 0; index < segments.length; index++) {
        const entries = this.#entriesUnder(segments.slice(0, index).join("/"));
        const segment = segments[index];
        if (entries === null) {
          break;
        }
        if (entries.has(segment)) {
          continue;
        }

        const actual = [...entries].find(
          (entry) => entry.toLowerCase() === segment.toLowerCase()
        );
        const tracked = segments.slice(0, index + 1).join("/");
        if (actual !== undefined && !reported.has(tracked)) {
          reported.add(tracked);
          const renamed = [...segments.slice(0, index), actual].join("/");
          yield `paths: git tracks "${tracked}" but the disk has "${renamed}": ` +
            `record the case-only rename with git mv -f "${tracked}" "${renamed}"`;
        }
        break;
      }
    }
  }

  #entriesUnder(
    directory: string
  ): Set<string> | null {
    if (!this.#entries.has(directory)) {
      const absolute = path.join(this.#root, directory);
      this.#entries.set(
        directory,
        fs.existsSync(absolute) ? new Set(fs.readdirSync(absolute)) : null
      );
    }

    return this.#entries.get(directory) ?? null;
  }
}
