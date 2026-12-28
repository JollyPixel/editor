// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { PhysicsPackages } from "#src/project/node/PhysicsPackages.ts";
import { TempFolder } from "../../helpers/tempFolder.ts";

// CONSTANTS
const kModule = "./dist/backend.js";

describe("PhysicsPackages", () => {
  test("lists the installed dependencies that declare a physics engine, as they are now", async() => {
    await using folder = await TempFolder.create();
    const packages = new PhysicsPackages(folder.path);
    assert.deepEqual(packages.list(), []);

    await folder.write("package.json", {
      dependencies: {
        "@acme/physics.jolt": "^1.0.0",
        "@acme/not-installed": "^1.0.0",
        "@acme/unlabelled": "^1.0.0",
        rapier: "^1.0.0",
        lodash: "^4.0.0"
      }
    });
    await folder.installPhysics("@acme/physics.jolt", { module: kModule, label: "Jolt" });
    await folder.installPhysics("rapier", { module: kModule, label: "Not the built-in" });
    await folder.installPhysics("@acme/unlabelled", { module: kModule });
    await folder.installPhysics("@acme/transitive", { module: kModule, label: "Transitive" });
    await folder.write("node_modules/lodash/package.json", { name: "lodash" });

    assert.deepEqual(packages.list(), [{ name: "@acme/physics.jolt", label: "Jolt" }]);
  });

  test("reads the module a package declares, and only from inside the package", async() => {
    await using folder = await TempFolder.create();
    const packages = new PhysicsPackages(folder.path);
    await folder.write("node_modules/secret.js", "secret");
    for (const [name, module] of [
      ["jolt", kModule],
      ["unbuilt", "./dist/missing.js"],
      ["escaping", "../secret.js"],
      ["rapier", kModule]
    ]) {
      await folder.installPhysics(name, { module, label: name }, "backend");
    }

    await folder.installPhysics("unlabelled", { module: kModule });
    await folder.write("node_modules/lodash/package.json", { name: "lodash" });

    assert.equal(new TextDecoder().decode(await packages.module("jolt")), "backend");
    for (const [name, message] of [
      ["unbuilt", /has no file ".\/dist\/missing\.js"/],
      ["escaping", /outside its package/],
      ["unlabelled", /invalid package\.json: [^]*label/],
      ["lodash", /no physics engine "lodash" installed/],
      ["rapier", /no physics engine "rapier" installed/],
      ["absent", /no physics engine "absent" installed/]
    ] as const) {
      await assert.rejects(packages.module(name), {
        name: "PhysicsPackageError",
        message
      });
    }
  });

  test("reads a module when the project path is cased unlike the disk", {
    skip: process.platform !== "win32"
  }, async() => {
    await using folder = await TempFolder.create();
    const packages = new PhysicsPackages(folder.path.toUpperCase());
    await folder.installPhysics("jolt", { module: kModule, label: "Jolt" }, "backend");

    assert.equal(new TextDecoder().decode(await packages.module("jolt")), "backend");
  });
});
