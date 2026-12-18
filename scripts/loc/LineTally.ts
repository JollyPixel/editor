// Import Internal Dependencies
import type { CodeFile } from "./CodeFile.ts";

export class LineTally {
  readonly lines: number;
  readonly #files: CodeFile[];

  constructor(
    files: Iterable<CodeFile>
  ) {
    this.#files = [...files];
    this.lines = this.#files.reduce((total, file) => total + file.lines, 0);
  }

  get files(): number {
    return this.#files.length;
  }

  by<TProperty extends "kind" | "category" | "workspace">(
    property: TProperty
  ): Map<CodeFile[TProperty], LineTally> {
    const groups = Map.groupBy(this.#files, (file) => file[property]);

    return new Map(
      Array.from(groups, ([name, files]) => [name, new LineTally(files)] as const)
        .sort(([leftName, left], [rightName, right]) => right.lines - left.lines ||
          leftName.localeCompare(rightName))
    );
  }
}
