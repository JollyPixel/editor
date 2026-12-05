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

export interface TestFilesWorkspace {
  directory: string;
  manifest: {
    dependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
  };
}

export class TestFiles {
  readonly #tracked: string[];
  readonly #workspaces: TestFilesWorkspace[];

  constructor(
    tracked: Iterable<string>,
    workspaces: Iterable<TestFilesWorkspace>
  ) {
    this.#tracked = [...tracked];
    this.#workspaces = [...workspaces];
  }

  * problems(): IterableIterator<string> {
    for (const file of this.#tracked) {
      if (
        file.startsWith("packages/") &&
        kTestFile.test(file) &&
        !file.split("/").includes("test")
      ) {
        yield `tests: move "${file}" under its workspace's test/ directory`;
      }
    }

    for (const { directory, manifest } of this.#workspaces) {
      const dependencies = Object.keys({
        ...manifest.dependencies,
        ...manifest.devDependencies
      });
      for (const name of dependencies) {
        const replacement = kForeignRunners[name];
        if (replacement !== undefined) {
          yield `tests: ${directory} depends on ${name}; use ${replacement} instead`;
        }
      }
    }
  }
}
