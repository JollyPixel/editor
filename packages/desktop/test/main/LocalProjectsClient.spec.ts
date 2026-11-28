// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, it } from "node:test";

// Import Internal Dependencies
import { LocalProjectsClient } from "../../src/main/LocalProjectsClient.ts";
import { runningServer } from "../helpers/FakeProcess.ts";

// CONSTANTS
const kCastle = {
  slug: "castle",
  root: "D:/games/castle",
  unavailable: null
};

function connected(): ReturnType<typeof runningServer> & {
  projects: LocalProjectsClient;
} {
  const fixture = runningServer();

  return {
    ...fixture,
    projects: new LocalProjectsClient(fixture.server)
  };
}

describe("LocalProjectsClient", () => {
  it("answers each call with the value of its own reply", async() => {
    const { projects, processes: [child] } = connected();

    const listed = projects.call({ name: "list" });
    const created = projects.call({ name: "create", root: kCastle.root });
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
    const { projects, processes: [child] } = connected();

    const forgotten = projects.call({ name: "forget", slug: "moon" });
    child.report({ type: "reply", id: 0, ok: false, message: "no project moon" });

    await assert.rejects(forgotten, { message: "no project moon" });
  });

  it("rejects pending calls when the server exits, and new calls until it runs again", async() => {
    const { projects, processes: [child] } = connected();

    const pending = projects.call({ name: "list" });
    child.exit(1);

    await assert.rejects(pending, { message: "The local server stopped." });
    await assert.rejects(projects.call({ name: "list" }), {
      message: "The local server is not running."
    });
  });

  it("announces a change of the project list", () => {
    const { projects, processes: [child] } = connected();
    let changes = 0;
    projects.on("changed", () => changes++);

    child.report({ type: "projects-changed" });

    assert.equal(changes, 1);
  });
});
