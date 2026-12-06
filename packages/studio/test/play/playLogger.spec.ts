// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { playLogger } from "../../src/play/playLogger.ts";
import type { PlayReport } from "../../src/play/report/PlayReporter.ts";

function createPlayLogger(
  search = ""
) {
  const written: unknown[][] = [];
  const reports: PlayReport[] = [];
  const causes: unknown[] = [];
  function write(
    ...values: unknown[]
  ): void {
    written.push(values);
  }
  const logger = playLogger({
    search,
    adapter: {
      log: write,
      warn: write,
      error: write
    },
    logged: (report, cause) => {
      reports.push(report);
      causes.push(cause);
    }
  });

  return { logger, written, reports, causes };
}

describe("playLogger", () => {
  test("reports each engine warning as one line with its details and namespace", () => {
    const { logger, reports, written } = createPlayLogger();

    logger.child({ namespace: "ecs.scene-instance" }).warn(
      "Missing asset skipped",
      {
        actor: "hero",
        type: "Model",
        assetId: "ghost"
      }
    );
    logger.child({ namespace: "ecs.world" }).info("Scene changed");

    assert.deepStrictEqual(reports, [
      {
        level: "warn",
        source: "logger",
        namespace: "ecs.scene-instance",
        message: "Missing asset skipped (actor: hero, type: Model, assetId: ghost)",
        trace: null
      }
    ]);
    assert.equal(written.length, 1);
  });

  test("reports a logged error with its stack and hands over its cause", async() => {
    const { logger, reports, causes } = createPlayLogger();
    const error = new Error("unreachable");

    await assert.rejects(
      logger.step("scene", () => Promise.reject(error)),
      error
    );
    logger.child({ namespace: "three" }).fatal("GPU device lost");

    assert.deepStrictEqual(reports, [
      {
        level: "error",
        source: "logger",
        namespace: "",
        message: "scene failed (error: unreachable)",
        trace: {
          origin: "error",
          stack: error.stack
        }
      },
      {
        level: "error",
        source: "logger",
        namespace: "three",
        message: "GPU device lost",
        trace: null
      }
    ]);
    assert.deepStrictEqual(causes, [error, undefined]);
  });

  test("enables every level for the namespaces of ?debug= and reports them as debug", () => {
    const { logger, reports } = createPlayLogger("?debug=ecs.*");

    logger.child({ namespace: "ecs.world" }).trace("Tick");
    logger.child({ namespace: "three" }).debug("Hidden");

    assert.equal(logger.isLevelEnabled("trace"), true);
    assert.deepStrictEqual(reports.map((report) => [report.level, report.message]), [
      ["debug", "Tick"]
    ]);
  });
});
