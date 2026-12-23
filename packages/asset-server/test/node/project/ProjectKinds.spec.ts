// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";

// Import Internal Dependencies
import { TEXTURE_KIND } from "#src/index.ts";
import {
  PackageResolver,
  ProjectFile,
  ProjectKinds
} from "#src/node.ts";
import {
  kindPackage,
  loadedKind,
  packageLoader
} from "../../helpers/kindPackages.ts";
import { writeKindPackage } from "../../helpers/packages.ts";
import { tempDirectory } from "../../helpers/tempDirectory.ts";

function loadKinds(
  packages: Record<string, string[]>
): Promise<ProjectKinds> {
  const names = Object.keys(packages);

  return ProjectKinds.load(
    new ProjectFile(path.resolve("project"), {
      version: 1,
      kinds: Object.fromEntries(names.map((name) => [name, {}]))
    }),
    {
      load: packageLoader(Object.fromEntries(names.map((name) => [
        name,
        { ASSET_KINDS: kindPackage(packages[name]) }
      ])))
    }
  );
}

describe("ProjectKinds", () => {
  test("loads the packages in declaration order, before the built-in kinds", async() => {
    const kinds = await loadKinds({
      "kind-b": ["beta", "gamma"],
      "kind-a": ["alpha"]
    });

    assert.deepEqual(kinds.packages.map(({ name }) => name), ["kind-b", "kind-a"]);
    assert.deepEqual(
      kinds.handlers().map(({ kind }) => kind),
      ["beta", "gamma", "alpha", TEXTURE_KIND]
    );
    const descriptors = kinds.descriptors();
    assert.deepEqual(
      descriptors.slice(0, 3),
      ["beta", "gamma", "alpha"].map((kind) => loadedKind(kind))
    );
    assert.partialDeepStrictEqual(descriptors.slice(3), [
      { kind: TEXTURE_KIND, label: "Texture", creatable: false, preview: "server" }
    ]);
  });

  test("imports packages from the project root by default, or through its resolver", async() => {
    await using directory = await tempDirectory();
    const project = directory.path("project");
    await writeKindPackage(directory.path("project", "kinds", "local"), "local-kind", "alpha");
    await writeKindPackage(
      directory.path("host", "node_modules", "kind-b"),
      "kind-b",
      "beta"
    );
    const local = { "./kinds/local": { size: 4 } };

    const alone = await ProjectKinds.load(new ProjectFile(project, { version: 1, kinds: local }));
    assert.deepEqual(alone.packages[0].handlers, [{ kind: "alpha", options: { size: 4 } }]);

    const hosted = await ProjectKinds.load(
      new ProjectFile(project, { version: 1, kinds: { ...local, "kind-b": {} } }),
      {
        resolver: new PackageResolver(project, {
          fallbacks: [directory.path("host")]
        })
      }
    );
    assert.deepEqual(
      hosted.handlers().map(({ kind }) => kind),
      ["alpha", "beta", TEXTURE_KIND]
    );
  });

  test("names both owners of a kind claimed twice", async() => {
    const cases = [
      {
        packages: { "kind-a": ["alpha"], "kind-b": ["beta", "alpha"] },
        message: "Asset kind \"alpha\" is declared by both \"kind-a\" and \"kind-b\"."
      },
      ...["texture", "binary"].map((kind) => {
        return {
          packages: { "kind-a": [kind] },
          message: `Asset kind "${kind}" is declared by both "@jolly-pixel/asset-server" and "kind-a".`
        };
      })
    ];
    for (const { packages, message } of cases) {
      await assert.rejects(loadKinds(packages), { name: "TypeError", message });
    }
  });

  test("replace swaps a package for one with other options", async() => {
    const kinds = await loadKinds({ "kind-a": ["alpha"] });
    const other = await loadKinds({ "kind-b": ["beta"] });
    const resized = kinds.packages[0].withOptions({ size: 16 });

    kinds.replace(resized);

    assert.strictEqual(kinds.find("kind-a"), resized);
    assert.strictEqual(kinds.handlers()[0], resized.handlers[0]);
    assert.throws(() => kinds.replace(other.packages[0]), TypeError);
  });
});
