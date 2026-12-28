// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { playLogger } from "#src/player/report/playLogger.ts";

function createPlayLogger(
  debug: string | null = null
) {
  const written: unknown[] = [];
  const logged: unknown[][] = [];
  function write(
    ...values: unknown[]
  ): void {
    written.push(values);
  }
  const logger = playLogger({
    debug,
    adapter: {
      log: write,
      warn: write,
      error: write
    },
    logged: (...args) => logged.push(args)
  });

  return { logger, written, logged };
}

describe("playLogger", () => {
  test("reports each engine warning as one line with its details and namespace", () => {
    const { logger, logged, written } = createPlayLogger();

    logger.child({ namespace: "ecs.scene-instance" }).warn(
      "Missing asset skipped",
      {
        actor: "hero",
        type: "Model",
        assetId: "ghost"
      }
    );
    logger.child({ namespace: "ecs.world" }).info("Scene changed");

    assert.deepEqual(logged.map(([report]) => report), [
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
    const { logger, logged } = createPlayLogger();
    const error = new Error("unreachable");
    const report = {
      level: "error",
      source: "logger"
    };

    await assert.rejects(logger.step("scene", () => Promise.reject(error)), error);
    logger.child({ namespace: "three" }).fatal("GPU device lost");

    assert.deepEqual(logged, [
      [{
        ...report,
        namespace: "",
        message: "scene failed (error: unreachable)",
        trace: {
          origin: "error",
          stack: error.stack
        }
      }, error],
      [{
        ...report,
        namespace: "three",
        message: "GPU device lost",
        trace: null
      }, undefined]
    ]);
  });

  test("enables every level for the debugged namespaces and reports them as debug", () => {
    const { logger, logged } = createPlayLogger("ecs.*");

    logger.child({ namespace: "ecs.world" }).trace("Tick");
    logger.child({ namespace: "three" }).debug("Hidden");

    assert.equal(logger.isLevelEnabled("trace"), true);
    assert.equal(logged.length, 1);
    assert.partialDeepStrictEqual(logged[0][0], { level: "debug", message: "Tick" });
  });
});
