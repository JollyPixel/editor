// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { setImmediate } from "node:timers/promises";

// Import Internal Dependencies
import {
  createServer,
  runningServer,
  type FakeProcess
} from "../../helpers/FakeProcess.ts";

// CONSTANTS
const kUrl = "http://127.0.0.1:4100/";
const kSessionCookie = "jolly_session=token; Max-Age=60; Path=/";
const kPassword = "correct horse battery staple";
const kCastle = {
  slug: "castle",
  root: "D:/games/castle",
  unavailable: null
};

function replyWithOwnerSession(
  child: FakeProcess
): void {
  child.report({
    type: "reply",
    id: 0,
    ok: true,
    value: kSessionCookie
  });
}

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

  for (const [when, reported, createsOwner] of [
    ["on start", kSessionCookie, false],
    ["as a new owner", null, true]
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
      if (createsOwner) {
        const created = server.createOwner("Alice", kPassword);
        replyWithOwnerSession(processes[0]);
        await created;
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

    const stopped = server.stop();
    signIn.resolve();
    await signIn.promise;

    assert.deepEqual(server.status, { state: "stopping" });
    processes[0].exit(0);
    await stopped;
  });

  it("creates the owner in the process, then signs in with its session", async() => {
    const signIns: string[] = [];
    const { server, processes } = createServer(async(_url, session) => {
      signIns.push(session);
    });
    server.start();
    const [child] = processes;
    child.report({
      type: "ready",
      url: kUrl,
      sessionCookie: null
    });

    const created = server.createOwner("Alice", kPassword);
    replyWithOwnerSession(child);
    await created;

    assert.deepEqual(child.commands, [{
      type: "call",
      id: 0,
      call: {
        name: "create-owner",
        username: "Alice",
        password: kPassword
      }
    }]);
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

  it("answers each call with the value of its own reply", async() => {
    const { server, processes: [child] } = runningServer();

    const listed = server.call({ name: "list" });
    const created = server.call({ name: "create", root: kCastle.root });
    child.report({ type: "reply", id: 1, ok: true, value: "castle" });
    child.report({ type: "reply", id: 0, ok: true, value: [kCastle] });

    assert.deepEqual(await listed, [kCastle]);
    assert.equal(await created, "castle");
    assert.deepEqual(child.commands, [
      { type: "call", id: 0, call: { name: "list" } },
      { type: "call", id: 1, call: { name: "create", root: kCastle.root } }
    ]);
  });

  it("rejects with the message of a failed call", async() => {
    const { server, processes: [child] } = runningServer();

    const forgotten = server.call({ name: "forget", slug: "moon" });
    child.report({ type: "reply", id: 0, ok: false, message: "no project moon" });

    await assert.rejects(forgotten, { message: "no project moon" });
  });

  it("rejects pending calls when the process exits, and new calls until it runs again", async() => {
    const { server, processes: [child] } = runningServer();

    const pending = server.call({ name: "list" });
    child.exit(1);

    await assert.rejects(pending, { message: "The local server stopped." });
    await assert.rejects(server.call({ name: "list" }), {
      message: "The local server is not running."
    });
  });

  it("announces a change of the project list", () => {
    const { server, processes: [child] } = runningServer();
    let changes = 0;
    server.on("projects-changed", () => changes++);

    child.report({ type: "projects-changed" });

    assert.equal(changes, 1);
  });
});
