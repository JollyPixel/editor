// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { setImmediate } from "node:timers/promises";

// Import Internal Dependencies
import {
  ProjectsDesk,
  type FolderPicker
} from "../../../src/main/local/ProjectsDesk.ts";
import { ownedServer } from "../../helpers/FakeProcess.ts";
import { FakeStudioWindows } from "../../helpers/FakeStudioWindows.ts";

function pickedFolder(
  root: string | null
): FolderPicker {
  return {
    existingFolder: () => Promise.resolve(root),
    newFolder: () => Promise.resolve(root)
  };
}

describe("ProjectsDesk", () => {
  it("creates the project in the picked folder and opens it signed in as the owner", async() => {
    const { server, processes } = await ownedServer();
    const windows = new FakeStudioWindows();
    const desk = new ProjectsDesk({
      server,
      folders: pickedFolder("D:/games/castle"),
      windows
    });

    const created = desk.create();
    await setImmediate();
    processes[0].report({
      type: "reply",
      id: 0,
      ok: true,
      value: "castle"
    });
    await created;

    assert.deepEqual(processes[0].commands, [{
      type: "call",
      id: 0,
      call: {
        name: "create",
        root: "D:/games/castle"
      }
    }]);
    assert.deepEqual(windows.opened, [
      ["http://127.0.0.1:4100/p/castle/", "persist:local"]
    ]);
  });

  it("sends nothing when the folder dialog is cancelled", async() => {
    const { server, processes } = await ownedServer();
    const windows = new FakeStudioWindows();
    const desk = new ProjectsDesk({
      server,
      folders: pickedFolder(null),
      windows
    });

    await desk.add();
    await desk.create();

    assert.deepEqual(processes[0].commands, []);
    assert.deepEqual(windows.opened, []);
  });
});
