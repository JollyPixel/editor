// Import Internal Dependencies
import type { Repository } from "../workspace/Repository.ts";

// CONSTANTS
const kTestFile = /\.(?:spec|test|tst|e2e|scenario|gpu)\.ts$/;
const kForeignRunners: Record<string, string> = {
  jsdom: "happy-dom",
  linkedom: "happy-dom",
  jest: "node:test",
  mocha: "node:test",
  vitest: "node:test",
  tsd: "tstyche",
  "expect-type": "tstyche"
};

export class TestFiles {
  readonly #repository: Repository;

  constructor(
    repository: Repository
  ) {
    this.#repository = repository;
  }

  * problems(): IterableIterator<string> {
    for (const file of this.#repository.files) {
      if (
        file.startsWith("packages/") &&
        kTestFile.test(file) &&
        !file.split("/").includes("test")
      ) {
        yield `tests: move "${file}" under its workspace's test/ directory`;
      }
    }

    for (const { relativePath, dependencyNames } of this.#repository.workspaces) {
      for (const name of dependencyNames) {
        const replacement = kForeignRunners[name];
        if (replacement !== undefined) {
          yield `tests: ${relativePath} depends on ${name}; use ${replacement} instead`;
        }
      }
    }
  }
}
