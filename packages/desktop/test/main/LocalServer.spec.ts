// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { setImmediate } from "node:timers/promises";

// Import Internal Dependencies
import { createServer } from "../helpers/FakeProcess.ts";

// CONSTANTS
const kUrl = "http://127.0.0.1:4100/";
const kSessionCookie = "jolly_session=token; Max-Age=60; Path=/";

describe("LocalServer", () => {
  it("runs without an owner once the process reports its URL and no session", () => {
    const signIns: string[] = [];
    const { server, processes, statuses } = createServer(async(_url, session) => {
      signIns.push(session);
    });

    server.start();
    processes[0].report({
      type: "ready",
      url: kUrl,
      sessionCookie: null
    });

    assert.deepEqual(statuses, [
      { state: "starting" },
      {
        state: "running",
        url: kUrl,
        owner: false
      }
    ]);
    assert.deepEqual(signIns, []);
  });

  it("signs in with the reported session before it runs as owned", async() => {
    const signIn = Promise.withResolvers<void>();
    const signIns: [string, string][] = [];
    const { server, processes } = createServer((url, session) => {
      signIns.push([url.href, session]);

      return signIn.promise;
    });

    server.start();
    processes[0].report({
      type: "ready",
      url: kUrl,
      sessionCookie: kSessionCookie
    });

    assert.deepEqual(server.status, { state: "starting" });
    signIn.resolve();
    await signIn.promise;

    assert.deepEqual(signIns, [[kUrl, kSessionCookie]]);
    assert.deepEqual(server.status, {
      state: "running",
      url: kUrl,
      owner: true
    });
  });

  for (const [when, reported, claimed] of [
    ["on start", kSessionCookie, null],
    ["as a new owner", null, kSessionCookie]
  ] as const) {
    it(`fails and kills the process when signing in fails ${when}`, async() => {
      const { server, processes } = createServer(
        () => Promise.reject(new Error("cookie refused"))
      );

      server.start();
      processes[0].report({
        type: "ready",
        url: kUrl,
        sessionCookie: reported
      });
      if (claimed !== null) {
        await server.claim(claimed);
      }
      await setImmediate();

      assert.deepEqual(server.status, {
        state: "failed",
        message: "The app could not sign in to the local server. cookie refused"
      });
      assert.equal(processes[0].killed, true);
    });
  }

  it("keeps stopping when the process is stopped while signing in", async() => {
    const signIn = Promise.withResolvers<void>();
    const { server, processes } = createServer(() => signIn.promise);
    server.start();
    processes[0].report({
      type: "ready",
      url: kUrl,
      sessionCookie: kSessionCookie
    });

    void server.stop();
    signIn.resolve();
    await signIn.promise;

    assert.deepEqual(server.status, { state: "stopping" });
  });

  it("claims the server with the session of a new owner", async() => {
    const signIns: string[] = [];
    const { server, processes } = createServer(async(_url, session) => {
      signIns.push(session);
    });
    server.start();
    processes[0].report({
      type: "ready",
      url: kUrl,
      sessionCookie: null
    });

    await server.claim(kSessionCookie);

    assert.deepEqual(signIns, [kSessionCookie]);
    assert.deepEqual(server.status, {
      state: "running",
      url: kUrl,
      owner: true
    });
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
      url: kUrl,
      sessionCookie: null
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
