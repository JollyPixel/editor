// Import Node.js Dependencies
import path from "node:path";
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { ProjectFolderError } from "#src/projects/node/errors/ProjectFolderError.ts";
import { ProjectHosting } from "#src/projects/node/ProjectHosting.ts";
import { TempFolder } from "../../helpers/tempFolder.ts";

describe("ProjectHosting", () => {
  test("serves the projects of a list under their slugs, the list kept in the state folder", async() => {
    await using folder = await TempFolder.create();
    const state = folder.join("state");
    const { registry, mount, ...hosting } = ProjectHosting.list(state, folder.join("created"));
    const root = await folder.writeProject("castle");

    await registry.add(root);

    assert.equal(hosting.state, state);
    assert.equal(mount.home, "/projects/");
    const reopened = ProjectHosting.list(state, folder.join("created"));
    assert.equal(await reopened.registry.resolve("castle"), root);
  });

  test("hosts one project that can be neither added to, renamed nor removed", async() => {
    const root = path.resolve("/games/castle");
    const { registry } = ProjectHosting.single(root);

    assert.deepEqual(await registry.list(), [{ slug: "castle", root }]);
    assert.equal(await registry.resolve("castle"), root);
    assert.equal(await registry.resolve("forest"), null);
    for (const change of [
      () => registry.create("forest", () => assert.fail("nothing is created")),
      () => registry.rename("castle", "forest"),
      () => registry.remove("castle"),
      () => registry.discard("castle")
    ]) {
      await assert.rejects(change(), ProjectFolderError);
    }
  });
});
