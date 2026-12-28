// Import Node.js Dependencies
import fs from "node:fs";
import path from "node:path";
import type { TestEvent } from "node:test/reporters";

// Import Internal Dependencies
import { ROOT_DIR } from "../workspace/root.ts";
import type { TestRecord } from "./WorkspaceTimings.ts";

export default async function* timingsReporter(
  source: AsyncIterable<TestEvent>
): AsyncGenerator<string> {
  const output = process.env.JOLLY_TEST_TIMINGS;
  if (output === undefined) {
    throw new Error("JOLLY_TEST_TIMINGS must name the file to append the timings to");
  }

  for await (const event of source) {
    if (event.type === "test:fail") {
      const { cause } = event.data.details.error;
      yield `${event.data.name}\n${cause instanceof Error ? cause.stack : String(cause)}\n`;
    }
    if (event.type !== "test:complete" || event.data.details.type === "suite") {
      continue;
    }

    const { name, file = "", details } = event.data;
    const record: TestRecord = {
      kind: path.resolve(name) === path.resolve(file) ? "file" : "test",
      file: path.relative(ROOT_DIR, file).split(path.sep).join("/"),
      name,
      durationMs: details.duration_ms,
      completedAt: performance.timeOrigin + performance.now(),
      passed: details.passed
    };
    fs.appendFileSync(output, `${JSON.stringify(record)}\n`);
  }
}
