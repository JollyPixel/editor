// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";

// Import Internal Dependencies
import {
  AssetServer,
  PackageResolver
} from "#src/node.ts";
import {
  writeKindPackage,
  writePackage
} from "../../helpers/packages.ts";
import { tempDirectory } from "../../helpers/tempDirectory.ts";

async function workspace() {
  const temporary = await tempDirectory();
  const project = temporary.path("project");
  await fs.mkdir(project);
  function createResolver(): PackageResolver {
    return new PackageResolver(project, {
      fallbacks: [temporary.path("host")],
      searchFolders: [temporary.path("packages"), temporary.path("missing"), temporary.path("more")]
    });
  }

  return Object.assign(temporary, {
    project,
    createResolver,
    resolver: createResolver()
  });
}

async function assertResolves(
  resolver: PackageResolver,
  specifier: string,
  directory: string,
  entry = "index.js"
): Promise<void> {
  assert.strictEqual(resolver.locate(specifier), await fs.realpath(directory));
  assert.strictEqual(
    await fs.realpath(resolver.resolve(specifier)),
    await fs.realpath(path.join(directory, entry))
  );
}

describe("PackageResolver — package names", () => {
  test("prefers the project, then the fallbacks, then the search folders", async() => {
    await using temporary = await workspace();
    const folders = [
      temporary.path("packages", "folder-name"),
      temporary.path("host", "node_modules", "@scope", "kind-a"),
      temporary.path("project", "node_modules", "@scope", "kind-a")
    ];
    await writeKindPackage(temporary.path("more", "kind-a"), "@scope/kind-a");
    await temporary.write("packages/notes.txt", "");
    await temporary.write("packages/empty/notes.txt", "");
    assert.deepEqual(
      temporary.resolver.directories,
      [temporary.project, temporary.path("host")]
    );

    for (const folder of folders) {
      await writeKindPackage(folder, "@scope/kind-a");
      await assertResolves(temporary.createResolver(), "@scope/kind-a", folder);
    }
  });

  test("names a package it cannot find, such as a search folder's directory name", async() => {
    await using temporary = await workspace();
    await writeKindPackage(temporary.path("packages", "folder-name"), "kind-a");

    assert.throws(() => temporary.resolver.locate("folder-name"), {
      name: "TypeError",
      message: "Cannot locate the package \"folder-name\"."
    });
    assert.throws(() => temporary.resolver.resolve("folder-name"), {
      name: "TypeError",
      message: "Cannot resolve the package \"folder-name\"."
    });
  });
});

describe("PackageResolver — local folders", () => {
  test("resolves a local folder against the project root only", async() => {
    await using temporary = await workspace();
    const { project, resolver } = temporary;
    const exported = await writeKindPackage(
      temporary.path("project", "kinds", "exported"),
      "exported-kind"
    );
    const main = await writePackage(
      temporary.path("project", "kinds", "main"),
      { main: "./entry.js" },
      { "entry.js": "export const value = 1;\n" }
    );
    await writeKindPackage(temporary.path("host", "kinds", "local"), "local");

    await assertResolves(resolver, "./kinds/exported", exported);
    await assertResolves(resolver, "./kinds/main", main, "entry.js");
    assert.deepEqual(resolver.findImporters("./kinds/local"), [
      path.join(project, "package.json")
    ]);
    assert.throws(() => resolver.locate("./kinds/local"), {
      name: "TypeError",
      message: `Cannot locate the package "./kinds/local" in "${project}".`
    });
  });

  test("keeps the project manifest and local packages out of the asset source", async() => {
    await using temporary = await workspace();
    const { project, resolver } = temporary;
    await writeKindPackage(temporary.path("project", "kinds", "local"), "local");
    await writeKindPackage(temporary.path("shared"), "shared");
    await writeKindPackage(temporary.path("project", "node_modules", "kind-a"), "kind-a");

    const ignore = resolver.ignoreGlobs(["./kinds/local", "../shared", "kind-a"]);
    await using assetServer = await AssetServer.open({ root: project, ignore });

    assert.deepEqual(ignore, ["package.json", "kinds/local/**"]);
    assert.ok(assetServer.source.isIgnored("package.json"));
    assert.ok(assetServer.source.isIgnored("kinds/local/index.js"));
    assert.ok(!assetServer.source.isIgnored("kinds/package.json"));
  });

  test("refuses a local package at the project root", async() => {
    await using temporary = await workspace();
    await writeKindPackage(temporary.project, "root");

    assert.throws(() => temporary.resolver.ignoreGlobs(["./"]), {
      name: "TypeError",
      message: "The package \"./\" cannot be the project root."
    });
  });
});

describe("PackageResolver — specifiers", () => {
  test("tells local paths from package names, and refuses anything else", async() => {
    await using temporary = await workspace();
    for (const specifier of ["./kinds/a", "../kinds/a", ".\\kinds\\a"]) {
      assert.ok(PackageResolver.isLocal(specifier), specifier);
    }
    for (const specifier of ["kind-a", "@scope/kind-a", ".hidden"]) {
      assert.ok(!PackageResolver.isLocal(specifier), specifier);
    }

    const absolute = await writeKindPackage(temporary.path("elsewhere"), "elsewhere");
    const error = {
      name: "TypeError",
      message: `"${absolute}" is neither a package name nor a path relative to the project.`
    };
    assert.throws(() => temporary.resolver.locate(absolute), error);
    assert.throws(() => temporary.resolver.resolve(absolute), error);
  });
});
