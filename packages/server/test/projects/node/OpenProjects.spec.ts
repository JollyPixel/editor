// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";
import { setImmediate as settled } from "node:timers/promises";

// Import Internal Dependencies
import { OpenProjects } from "#src/projects/node/OpenProjects.ts";
import { recordingLogger } from "../../helpers/recordingLogger.ts";

// CONSTANTS
const kIdleMs = 1_000;

class FakeProject implements AsyncDisposable {
  closed = false;
  #closing: Promise<void> | undefined;

  constructor(
    closing?: Promise<void>
  ) {
    this.#closing = closing;
  }

  async [Symbol.asyncDispose](): Promise<void> {
    await this.#closing;
    this.closed = true;
  }
}

function countingProjects(
  open: () => FakeProject = () => new FakeProject()
): { projects: OpenProjects<FakeProject>; opened: FakeProject[]; } {
  const opened: FakeProject[] = [];
  const projects = new OpenProjects<FakeProject>({
    idleMs: kIdleMs,
    open: async() => {
      const project = open();
      opened.push(project);

      return project;
    },
    logger: recordingLogger().logger
  });

  return {
    projects,
    opened
  };
}

describe("OpenProjects", () => {
  test("shares one opening between concurrent requests", async() => {
    const { projects, opened } = countingProjects();

    const [first, second] = await Promise.all([
      projects.acquire("castle"),
      projects.acquire("castle")
    ]);

    assert.equal(opened.length, 1);
    assert.equal(first.project, second.project);
  });

  test("opens again after a failed opening", async() => {
    let busy = true;
    const { projects, opened } = countingProjects(() => {
      if (busy) {
        throw new Error("the disk is busy");
      }

      return new FakeProject();
    });

    await assert.rejects(projects.acquire("castle"), /the disk is busy/);
    busy = false;
    using lease = await projects.acquire("castle");

    assert.equal(lease.project, opened[0]);
  });

  test("closes a project whose opening fails", async() => {
    const { projects } = countingProjects(() => {
      throw new Error("the disk is busy");
    });

    const opening = assert.rejects(projects.acquire("castle"), /the disk is busy/);
    await projects.close("castle");
    await opening;
  });

  test("closes a project once it has had no lease for the idle delay", async(t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const { projects, opened } = countingProjects();
    const held = await projects.acquire("castle");
    const released = await projects.acquire("castle");

    released[Symbol.dispose]();
    t.mock.timers.tick(kIdleMs);
    await settled();
    assert.equal(opened[0].closed, false);

    held[Symbol.dispose]();
    for (const [elapsed, closed] of [[kIdleMs - 1, false], [1, true]] as const) {
      t.mock.timers.tick(elapsed);
      await settled();

      assert.equal(opened[0].closed, closed);
    }

    using _reopened = await projects.acquire("castle");
    assert.equal(opened.length, 2);
  });

  test("a request during the close waits, then opens the project again", async() => {
    const closing = Promise.withResolvers<void>();
    const { projects, opened } = countingProjects(() => new FakeProject(closing.promise));
    using _first = await projects.acquire("castle");

    const closed = projects.close("castle");
    const reopening = projects.acquire("castle");
    closing.resolve();
    await closed;
    using reopened = await reopening;

    assert.equal(opened[0].closed, true);
    assert.equal(reopened.project, opened[1]);
  });

  test("retire closes the project and holds requests until its action finished", async() => {
    const { projects, opened } = countingProjects();
    (await projects.acquire("castle"))[Symbol.dispose]();
    const moving = Promise.withResolvers<void>();
    const events: string[] = [];

    const retired = projects.retire("castle", async() => {
      await moving.promise;
      events.push(`moved with castle closed: ${opened[0].closed}`);

      return "moved";
    });
    const reopening = projects.acquire("castle").then((lease) => {
      events.push("reopened");

      return lease;
    });
    await settled();
    moving.resolve();
    using _reopened = await reopening;

    assert.equal(await retired, "moved");
    assert.deepEqual(events, ["moved with castle closed: true", "reopened"]);
    assert.equal(opened.length, 2);
  });
});
