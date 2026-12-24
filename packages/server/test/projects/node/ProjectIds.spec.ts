// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

// Import Internal Dependencies
import { DuplicateProjectError } from "#src/projects/node/errors/DuplicateProjectError.ts";
import { ProjectFolder } from "#src/projects/node/ProjectFolder.ts";
import { ProjectIds } from "#src/projects/node/ProjectIds.ts";
import { TempFolder } from "../../helpers/tempFolder.ts";

describe("ProjectIds", () => {
  test("refuses a copied folder until the first one changes its id", async() => {
    await using folder = await TempFolder.create();
    const id = randomUUID();
    await folder.writeProject("castle", { id });
    await folder.writeProject("copy", { id });
    const ids = new ProjectIds(new ProjectFolder(folder.path));

    await ids.claim(id, "castle");
    await assert.rejects(ids.claim(id, "copy"), DuplicateProjectError);

    await folder.writeProject("castle", { id: randomUUID() });
    await ids.claim(id, "copy");
  });
});
