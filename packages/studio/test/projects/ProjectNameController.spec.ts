// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { projectRefSchema } from "@jolly-pixel/server";

// Import Internal Dependencies
import { ProjectNameController } from "../../src/projects/page/ProjectNameController.ts";
import {
  isProjectArchive,
  slugFromArchive,
  slugProblem
} from "../../src/projects/projectSlug.ts";

function controller(
  slug = "",
  taken: string[] = []
): ProjectNameController {
  const name = new ProjectNameController({
    requestUpdate: () => undefined
  });
  name.start({ slug, taken });

  return name;
}

describe("projectSlug", () => {
  test("names a project after its archive, within what the server accepts", () => {
    for (const [fileName, slug] of [
      ["castle.zip", "castle"],
      ["Space Truckers v2.zip", "Space-Truckers-v2"],
      ["Été (final).ZIP", "Ete-final"],
      ["--draft.zip", "draft"],
      ["notes.v1.zip", "notes.v1"],
      [`${"a".repeat(63)} b.zip`, "a".repeat(63)]
    ]) {
      assert.equal(slugFromArchive(fileName), slug);
      assert.ok(projectRefSchema.safeParse({ slug }).success);
      assert.ok(isProjectArchive(fileName));
    }
    assert.ok(!isProjectArchive("castle.zip.txt"));
  });

  test("refuses a malformed slug or one another project uses", () => {
    assert.equal(slugProblem("moon", ["sun"]), null);
    assert.equal(slugProblem("sun", ["sun"]), "A project is already named \"sun\".");
    for (const slug of [".hidden", "two words", "a".repeat(65)]) {
      assert.match(slugProblem(slug, []) ?? "", /^Use up to 64 letters/, slug);
    }
  });
});

describe("ProjectNameController", () => {
  test("is ready only once the name changed to a free, well-formed one", () => {
    const name = controller("moon", ["sun"]);

    for (const [value, ready] of [
      ["moon", false],
      ["sun", false],
      ["", false],
      [" mars ", true]
    ] as const) {
      name.input(value);

      assert.equal(name.ready, ready, value);
    }
    assert.equal(name.slug, "mars");
  });

  test("takes a suggestion only while the name is empty", () => {
    const name = controller();

    name.suggest("moon");
    name.suggest("mars");

    assert.equal(name.slug, "moon");
  });

  test("ignores a second submit while the first is pending", async() => {
    const name = controller();
    name.input("moon");
    const submitted: string[] = [];
    const { promise, resolve } = Promise.withResolvers<void>();

    const first = name.submit(async(slug) => {
      submitted.push(slug);
      await promise;
    });
    assert.equal(name.pending, true);
    assert.equal(await name.submit(() => assert.fail("submitted twice")), false);
    resolve();

    assert.equal(await first, true);
    assert.equal(name.pending, false);
    assert.deepEqual(submitted, ["moon"]);
  });

  test("keeps a refused name with the server's reason until it is edited", async() => {
    const name = controller();
    name.input("moon");

    assert.equal(await name.submit(async() => {
      throw new Error("The disk is full.");
    }), false);
    assert.equal(name.refusal, "The disk is full.");
    assert.equal(name.ready, true);

    name.input("moons");
    assert.equal(name.refusal, null);
  });
});
