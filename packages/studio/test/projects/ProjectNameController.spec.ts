// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  ProjectNameController
} from "../../src/projects/page/ProjectNameController.ts";

describe("ProjectNameController", () => {
  test("is ready only once the name changed to a free, well-formed one", () => {
    const name = controller();
    name.start({
      slug: "moon",
      taken: ["sun"]
    });
    assert.equal(name.ready, false);

    name.input("sun");
    assert.equal(name.ready, false);

    name.input(" mars ");
    assert.equal(name.slug, "mars");
    assert.equal(name.ready, true);
  });

  test("ignores a second submit while the first is pending", async() => {
    const name = controller();
    name.start({
      slug: "",
      taken: []
    });
    name.input("moon");
    const submitted: string[] = [];
    const { promise, resolve } = Promise.withResolvers<void>();

    const first = name.submit(async(slug) => {
      submitted.push(slug);
      await promise;
    });
    const second = await name.submit(async(slug) => {
      submitted.push(slug);
    });
    resolve();

    assert.equal(second, false);
    assert.equal(await first, true);
    assert.deepEqual(submitted, ["moon"]);
  });

  test("keeps a refused name with the server's reason until it is edited", async() => {
    const name = controller();
    name.start({
      slug: "",
      taken: []
    });
    name.input("moon");

    const done = await name.submit(async() => {
      throw new Error("The disk is full.");
    });

    assert.equal(done, false);
    assert.equal(name.refusal, "The disk is full.");
    assert.equal(name.ready, true);

    name.input("moons");
    assert.equal(name.refusal, null);
  });
});

function controller(): ProjectNameController {
  return new ProjectNameController({
    requestUpdate: () => undefined
  });
}
