// Import Node.js Dependencies
import {
  describe,
  test,
  type TestContext
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { createServer } from "vite";

// Import Internal Dependencies
import {
  createProjectFileWatchPlugin,
  ProjectFile
} from "#src/node.ts";
import { tempDirectory } from "../../helpers/tempDirectory.ts";

async function watchedProject(
  t: TestContext,
  file: ProjectFile
) {
  const vite = await createServer({
    root: file.root,
    configFile: false,
    logLevel: "silent",
    appType: "custom",
    server: {
      middlewareMode: true,
      watch: null
    },
    plugins: [createProjectFileWatchPlugin(file)]
  });
  const restarted = Promise.withResolvers<void>();

  return {
    change: (path: string) => vite.watcher.emit("change", path),
    restart: t.mock.method(vite, "restart", async() => restarted.resolve()),
    restarted: restarted.promise,
    checks: t.mock.method(file, "isStale").mock,
    [Symbol.asyncDispose]: () => vite.close()
  };
}

describe("createProjectFileWatchPlugin", () => {
  test("restarts the server when the project file changes", async(t) => {
    await using directory = await tempDirectory();
    const file = await ProjectFile.readOrCreate(directory.root, { version: 1 });
    await using project = await watchedProject(t, file);

    project.change(file.path);
    assert.strictEqual(await project.checks.calls[0].result, false);

    project.change(directory.path("other.json"));
    assert.strictEqual(project.checks.callCount(), 1);

    const edited = await ProjectFile.read(directory.root);
    await edited.replace({ editors: [] });
    project.change(file.path);
    await project.restarted;
    assert.strictEqual(project.restart.mock.callCount(), 1);
  });

  test("ignores a project file kept in memory", async(t) => {
    await using directory = await tempDirectory();
    const file = await ProjectFile.open(directory.root, { version: 1 }, { inMemory: true });
    await using project = await watchedProject(t, file);

    project.change(file.path);

    assert.strictEqual(project.checks.callCount(), 0);
  });
});
