export interface TestRecord {
  kind: "file" | "test";
  file: string;
  name: string;
  durationMs: number;
  completedAt: number;
  passed: boolean;
}

export interface WorkspaceRun {
  workspace: string;
  startedAt: number;
  endedAt: number;
  exitCode: number;
  records: Iterable<TestRecord>;
}

export interface LingeringFile {
  file: string;
  lingerMs: number;
}

export class WorkspaceTimings {
  readonly workspace: string;
  readonly wallMs: number;
  readonly startupMs: number;
  readonly lingerMs: number;
  readonly exitCode: number;
  readonly tests: readonly TestRecord[];
  readonly #files: readonly TestRecord[];

  constructor(
    run: WorkspaceRun
  ) {
    const records = [...run.records];
    this.workspace = run.workspace;
    this.exitCode = run.exitCode;
    this.wallMs = run.endedAt - run.startedAt;
    this.tests = records.filter((record) => record.kind === "test");
    this.#files = records.filter((record) => record.kind === "file");

    const starts = this.tests.map((record) => record.completedAt - record.durationMs);
    const ends = this.tests.map((record) => record.completedAt);
    this.startupMs = Math.max(0, starts.reduce((a, b) => Math.min(a, b), run.endedAt) - run.startedAt);
    this.lingerMs = run.endedAt - ends.reduce((a, b) => Math.max(a, b), run.startedAt);
  }

  slowerThan(
    thresholdMs: number
  ): TestRecord[] {
    return this.tests
      .filter((record) => record.durationMs > thresholdMs)
      .sort((left, right) => right.durationMs - left.durationMs);
  }

  lingeringFiles(
    thresholdMs: number
  ): LingeringFile[] {
    const lastTests = new Map<string, number>();
    for (const { file, completedAt } of this.tests) {
      lastTests.set(file, Math.max(lastTests.get(file) ?? 0, completedAt));
    }

    return this.#files
      .map(({ file, completedAt }) => {
        return {
          file,
          lingerMs: completedAt - (lastTests.get(file) ?? completedAt)
        };
      })
      .filter(({ lingerMs }) => lingerMs > thresholdMs)
      .sort((left, right) => right.lingerMs - left.lingerMs);
  }
}
