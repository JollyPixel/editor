// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, it } from "node:test";

// Import Internal Dependencies
import { createServer } from "../helpers/FakeProcess.ts";

describe("LocalServer", () => {
  it("runs once the process reports its URL", () => {
    const { server, processes, statuses } = createServer();

    server.start();
    processes[0].report({
      type: "ready",
      url: "http://127.0.0.1:4100/"
    });

    assert.deepEqual(statuses, [
      { state: "starting" },
      {
        state: "running",
        url: "http://127.0.0.1:4100/"
      }
    ]);
  });

  it("spawns one process when started twice", () => {
    const { server, processes } = createServer();

    server.start();
    server.start();

    assert.equal(processes.length, 1);
  });

  it("fails with the reported message and kills the process", () => {
    const { server, processes } = createServer();

    server.start();
    processes[0].report({
      type: "failed",
      message: "\"index.html\" is missing"
    });

    assert.deepEqual(server.status, {
      state: "failed",
      message: "\"index.html\" is missing"
    });
    assert.equal(processes[0].killed, true);
  });

  it("fails when the process exits on its own", () => {
    const { server, processes } = createServer();

    server.start();
    processes[0].report({
      type: "ready",
      url: "http://127.0.0.1:4100/"
    });
    processes[0].exit(3);

    assert.deepEqual(server.status, {
      state: "failed",
      message: "The local server exited with code 3."
    });
  });

  it("starts a new process after a failure", () => {
    const { server, processes } = createServer();

    server.start();
    processes[0].exit(1);
    server.start();

    assert.equal(processes.length, 2);
    assert.deepEqual(server.status, { state: "starting" });
  });

  it("asks the process to stop and resolves once it exits", async() => {
    const { server, processes, statuses } = createServer();
    server.start();
    const [child] = processes;

    const stopped = server.stop();
    child.exit(0);
    await stopped;

    assert.deepEqual(child.commands, [{ type: "stop" }]);
    assert.equal(child.killed, false);
    assert.deepEqual(statuses.slice(-2), [
      { state: "stopping" },
      { state: "stopped" }
    ]);
  });

  it("kills a process that does not exit in time", async(t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const { server, processes } = createServer();
    server.start();

    const stopped = server.stop();
    t.mock.timers.tick(5_000);
    await stopped;

    assert.equal(processes[0].killed, true);
    assert.deepEqual(server.status, { state: "stopped" });
  });
});
