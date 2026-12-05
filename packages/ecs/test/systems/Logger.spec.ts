// Import Node.js Dependencies
import {
  describe,
  test,
  mock
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  Logger,
  type LogEntry
} from "../../src/systems/Logger.ts";

function createAdapter() {
  return {
    log: mock.fn(),
    warn: mock.fn(),
    error: mock.fn()
  };
}

describe("Systems.Logger", () => {
  test("should route each level to its console method", () => {
    const adapter = createAdapter();
    const logger = new Logger({ level: "trace", namespaces: ["*"], adapter })
      .child({ namespace: "systems" });

    logger.debug("debug");
    logger.warn("warn", { reason: "test" });
    logger.fatal("fatal");

    assert.deepEqual(adapter.log.mock.calls[0].arguments, ["[DEBUG] [systems] debug"]);
    assert.deepEqual(adapter.warn.mock.calls[0].arguments, ["[WARN] [systems] warn", { reason: "test" }]);
    assert.deepEqual(adapter.error.mock.calls[0].arguments, ["[FATAL] [systems] fatal"]);
  });

  test("should drop messages below the minimum level", () => {
    const adapter = createAdapter();
    const logger = new Logger({ level: "warn", namespaces: ["*"], adapter });

    logger.info("info");
    logger.error("error");

    assert.strictEqual(adapter.log.mock.callCount(), 0);
    assert.strictEqual(adapter.error.mock.callCount(), 1);
  });

  test("should write warnings and errors whatever their namespace", () => {
    const adapter = createAdapter();
    const logger = new Logger({ adapter }).child({ namespace: "editor" });

    logger.info("info");
    logger.warn("warn");
    logger.error("error");

    assert.strictEqual(adapter.log.mock.callCount(), 0);
    assert.deepEqual(adapter.warn.mock.calls[0].arguments, ["[WARN] [editor] warn"]);
    assert.deepEqual(adapter.error.mock.calls[0].arguments, ["[ERROR] [editor] error"]);
  });

  test("should hand each written message to its listener as an entry", () => {
    const entries: LogEntry[] = [];
    const logger = new Logger({
      level: "warn",
      namespaces: ["*"],
      adapter: createAdapter(),
      listener: (entry) => entries.push(entry)
    });

    logger.child({ namespace: "ecs" }).warn("warn", { reason: "test" });
    logger.child({ namespace: "ecs" }).info("info");

    assert.deepEqual(entries, [{
      level: "warn",
      namespace: "ecs",
      message: "warn",
      meta: { reason: "test" }
    }]);
  });

  test("should report a failing listener to the adapter instead of the caller", () => {
    const adapter = createAdapter();
    const error = new Error("closed");
    const logger = new Logger({
      adapter,
      listener: () => {
        throw error;
      }
    });

    logger.warn("warn");

    assert.deepEqual(adapter.error.mock.calls[0].arguments, [
      "[ERROR] [root] log listener failed",
      { error }
    ]);
  });

  test("should disable a pattern enabled twice", () => {
    const logger = new Logger();

    logger.enableNamespace("*");
    logger.enableNamespace("*");
    logger.disableNamespace("*");

    assert.strictEqual(logger.isNamespaceEnabled(), false);
  });

  test("should silence every level with void", () => {
    const adapter = createAdapter();
    const logger = new Logger({ level: "void", namespaces: ["*"], adapter });

    logger.fatal("fatal");
    logger.error("error");

    assert.strictEqual(adapter.error.mock.callCount(), 0);
  });

  test("should log a step around the operation it runs", async() => {
    const adapter = createAdapter();
    const logger = new Logger({ level: "debug", namespaces: ["*"], adapter })
      .child({ namespace: "boot" });

    const result = await logger.step(
      "load",
      () => Promise.resolve(42),
      { id: "map" }
    );

    assert.strictEqual(result, 42);
    assert.deepEqual(adapter.log.mock.calls[0].arguments, [
      "[DEBUG] [boot] load started",
      { id: "map" }
    ]);
    const [line, meta] = adapter.log.mock.calls[1].arguments;
    assert.strictEqual(line, "[DEBUG] [boot] load done");
    assert.strictEqual(meta.id, "map");
    assert.strictEqual(typeof meta.ms, "number");
  });

  test("should record a settled step as a performance measure while logging is off", async() => {
    const adapter = createAdapter();
    const logger = new Logger({ adapter }).child({ namespace: "editor" });

    await logger.step("scene", () => Promise.resolve());
    void logger.step("pending", () => new Promise<void>(() => void 0));

    const measures = performance.getEntriesByType("measure")
      .filter(({ name }) => name.startsWith("editor:"));
    assert.deepEqual(measures.map(({ name }) => name), ["editor:scene"]);
    assert.strictEqual(adapter.log.mock.callCount(), 0);
    performance.clearMeasures("editor:scene");
  });

  test("should log a failed step and rethrow its error", async() => {
    const adapter = createAdapter();
    const logger = new Logger({ level: "debug", namespaces: ["*"], adapter });
    const error = new Error("unreachable");

    await assert.rejects(
      logger.step("connect", () => Promise.reject(error)),
      error
    );

    assert.deepEqual(adapter.error.mock.calls[0].arguments, [
      "[ERROR] [root] connect failed",
      { error }
    ]);
  });

  test("should enable the namespaces a dotted pattern matches", () => {
    const cases: Array<[pattern: string, namespace: string, enabled: boolean]> = [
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
      const logger = new Logger({ namespaces: [pattern] })
        .child({ namespace });

      assert.equal(
        logger.isNamespaceEnabled(),
        enabled,
        `${pattern} against ${namespace}`
      );
    }
  });

  test("should leave a pending step at its started line", () => {
    const adapter = createAdapter();
    const logger = new Logger({ level: "debug", namespaces: ["*"], adapter });

    void logger.step("scene", () => new Promise<void>(() => void 0));

    assert.deepEqual(adapter.log.mock.calls.map((call) => call.arguments), [
      ["[DEBUG] [root] scene started"]
    ]);
  });
});
