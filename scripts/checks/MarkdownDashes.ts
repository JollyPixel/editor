// Import Internal Dependencies
import type { Repository } from "../workspace/Repository.ts";

// CONSTANTS
const kEmDash = "—";
const kGenerated = /(^|\/)CHANGELOG\.md$/;

export class MarkdownDashes {
  readonly #repository: Repository;

  constructor(
    repository: Repository
  ) {
    this.#repository = repository;
  }

  * problems(): IterableIterator<string> {
    for (const file of this.#repository.files) {
      if (!file.endsWith(".md") || kGenerated.test(file)) {
        continue;
      }

      const lines = this.#repository.read(file)?.split("\n") ?? [];
      for (const [index, line] of lines.entries()) {
        if (line.includes(kEmDash)) {
          yield `${file}:${index + 1}: replace the em dash with a colon, comma, ` +
            "parentheses or a new sentence";
        }
      }
    }
  }
}
