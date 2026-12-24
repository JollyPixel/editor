// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  Logger,
  type LogEntry,
  type LoggerOptions
} from "../../src/systems/Logger.ts";

function createLogger(
  options: LoggerOptions = {},
  namespace?: string
) {
  const lines: unknown[][] = [];
  const root = new Logger({
    adapter: {
      log: (...args) => lines.push(["log", ...args]),
      warn: (...args) => lines.push(["warn", ...args]),
      error: (...args) => lines.push(["error", ...args])
    },
    ...options
  });

  return {
    logger: namespace === undefined ? root : root.child({ namespace }),
    lines
  };
}

function logEveryLevel(
  logger: Logger
): void {
  for (const level of ["trace", "debug", "info", "warn", "error", "fatal"] as const) {
    logger[level](level);
  }
}

describe("Systems.Logger", () => {
  test("routes each level to its console method", () => {
    const { logger, lines } = createLogger({ level: "trace", namespaces: ["*"] }, "systems");
    logEveryLevel(logger);
    logger.warn("warn", { reason: "test" });
    assert.deepEqual(lines, [
      ["log", "[TRACE] [systems] trace"],
      ["log", "[DEBUG] [systems] debug"],
      ["log", "[INFO] [systems] info"],
      ["warn", "[WARN] [systems] warn"],
      ["error", "[ERROR] [systems] error"],
      ["error", "[FATAL] [systems] fatal"],
      ["warn", "[WARN] [systems] warn", { reason: "test" }]
    ]);
  });

  test("drops the messages below its level, and all of them with void", () => {
    const { logger, lines } = createLogger({ level: "error", namespaces: ["*"] });
    logEveryLevel(logger);
    assert.equal(lines.length, 2);
    logger.level = "void";
    assert.equal(logger.level, "void");
    logEveryLevel(logger);
    assert.equal(lines.length, 2);
  });

  test("writes warnings and errors whatever their namespace, nothing else by default", () => {
    const { logger, lines } = createLogger({}, "editor");
    logEveryLevel(logger);
    assert.deepEqual(lines.map(([method]) => method), ["warn", "error", "error"]);
  });

  test("hands each written message to its listener as an entry", () => {
    const entries: LogEntry[] = [];
    const { logger } = createLogger({
      level: "warn",
      listener: (entry) => entries.push(entry)
    }, "ecs");
    logger.warn("warn", { reason: "test" });
    logger.info("info");
    assert.deepEqual(entries, [{
      level: "warn",
      namespace: "ecs",
      message: "warn",
      meta: { reason: "test" }
    }]);
  });

  test("reports a failing listener to the adapter instead of the caller", () => {
    const error = new Error("closed");
    const { logger, lines } = createLogger({
      listener: () => {
        throw error;
      }
    });
    logger.warn("warn");
    assert.deepEqual(lines[1], ["error", "[ERROR] [root] log listener failed", { error }]);
  });

  test("enables the namespaces a dotted pattern matches, until it is disabled", () => {
    const cases: [pattern: string, namespace: string, enabled: boolean][] = [
      ["*", "editor.panel", true],
      ["boot.*", "boot", true],
      ["boot.*", "boot.scene.assets", true],
      ["boot.*", "bootstrap", false],
      ["boot.*.assets", "boot.scene.assets", true],
      ["boot.*.assets", "boot.scene.deep.assets", false],
      ["boot.scene", "boot.scene", true],
      ["boot.scene", "boot", false]
    ];
    for (const [pattern, namespace, enabled] of cases) {
      const { logger } = createLogger({}, namespace);
      logger.enableNamespace(pattern);
      logger.enableNamespace(pattern);
      assert.equal(logger.isNamespaceEnabled(), enabled, `${pattern} against ${namespace}`);
      logger.disableNamespace(pattern, "unknown");
      assert.equal(logger.isNamespaceEnabled(), false);
    }
  });
});

describe("Systems.Logger.step", () => {
  test("logs around the operation it runs", async() => {
    const { logger, lines } = createLogger({ level: "debug", namespaces: ["*"] }, "boot");
    assert.equal(await logger.step("load", async() => 42, { id: "map" }), 42);
    const [started, [, done, meta]] = lines;
    assert.deepEqual(started, ["log", "[DEBUG] [boot] load started", { id: "map" }]);
    assert.equal(done, "[DEBUG] [boot] load done");
    assert.partialDeepStrictEqual(meta, { id: "map" });
    assert.equal(typeof Reflect.get(Object(meta), "ms"), "number");
  });

  test("measures a settled operation only, even while logging is off", async() => {
    const { logger, lines } = createLogger({}, "editor");
    await logger.step("scene", () => Promise.resolve());
    void logger.step("pending", () => new Promise<void>(() => void 0));
    const names = performance.getEntriesByType("measure").map(({ name }) => name);
    assert.deepEqual(names.filter((name) => name.startsWith("editor:")), ["editor:scene"]);
    assert.deepEqual(lines, []);
    performance.clearMeasures("editor:scene");
  });

  test("logs a failure and rethrows its error", async() => {
    const { logger, lines } = createLogger();
    const error = new Error("unreachable");
    await assert.rejects(logger.step("connect", () => Promise.reject(error)), error);
    assert.deepEqual(lines, [["error", "[ERROR] [root] connect failed", { error }]]);
  });
});
