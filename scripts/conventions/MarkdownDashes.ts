// Import Node.js Dependencies
import fs from "node:fs";
import path from "node:path";

// CONSTANTS
const kEmDash = "—";
const kGenerated = /(^|\/)CHANGELOG\.md$/;

export class MarkdownDashes {
  readonly #root: string;
  readonly #files: string[];

  constructor(
    root: string,
    tracked: Iterable<string>
  ) {
    this.#root = root;
    this.#files = [...tracked].filter(
      (file) => file.endsWith(".md") && !kGenerated.test(file)
    );
  }

  * problems(): IterableIterator<string> {
    for (const file of this.#files) {
      const absolute = path.join(this.#root, file);
      if (!fs.existsSync(absolute)) {
        continue;
      }

      const lines = fs.readFileSync(absolute, "utf8").split("\n");
      for (const [index, line] of lines.entries()) {
        if (line.includes(kEmDash)) {
          yield `${file}:${index + 1}: replace the em dash with a colon, comma, ` +
            "parentheses or a new sentence";
        }
      }
    }
  }
}
