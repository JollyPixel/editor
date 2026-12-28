// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  createProjectContributionsPlugin,
  findProjectContributions,
  PackageResolver,
  ProjectKinds,
  PROJECT_CONTRIBUTIONS_MODULE_PREFIX
} from "#src/node.ts";
import { writePackage } from "../../helpers/packages.ts";
import { tempDirectory } from "../../helpers/tempDirectory.ts";
import { bundleApp } from "../../helpers/viteApp.ts";

function writeContributor(
  directory: string,
  name: string,
  marker: string
): Promise<string> {
  return writePackage(
    directory,
    {
      name,
      exports: {
        ".": "./index.js",
        "./scene": {
          import: "./scene.js"
        }
      },
      jollypixel: {
        scene: "./scene"
      }
    },
    {
      "index.js": "export const root = true;\n",
      "scene.js": `export const SCENE = ${JSON.stringify(marker)};\n`
    }
  );
}

describe("project contributions", () => {
  test("bundles the field's export of each project package that declares it", async() => {
    await using directory = await tempDirectory();
    await writeContributor(
      directory.path("project", "editors", "local"),
      "local-editor",
      "local-marker"
    );
    await writeContributor(
      directory.path("host", "node_modules", "editor-b"),
      "editor-b",
      "fallback-marker"
    );
    await writePackage(
      directory.path("host", "node_modules", "kind-c"),
      { name: "kind-c", exports: "./index.js" },
      { "index.js": "export const KIND = \"silent-marker\";\n" }
    );
    const resolver = new PackageResolver(directory.path("project"), {
      fallbacks: [directory.path("host")]
    });

    const bundle = await bundleApp(
      directory,
      `import contributions from "${PROJECT_CONTRIBUTIONS_MODULE_PREFIX}scene";\n` +
      "document.title = JSON.stringify(contributions.map(({ name, module }) => [name, module.SCENE]));\n",
      createProjectContributionsPlugin(
        new ProjectKinds([], resolver),
        ["./editors/local", "editor-b", "kind-c", "editor-b"]
      )
    );

    assert.match(bundle, /local-marker/);
    assert.strictEqual(bundle.match(/fallback-marker/g)?.length, 1);
    assert.doesNotMatch(bundle, /silent-marker/);
  });

  test("accepts the package root as a contribution", async() => {
    await using directory = await tempDirectory();
    await writePackage(
      directory.path("project", "node_modules", "root-editor"),
      {
        name: "root-editor",
        exports: "./index.js",
        jollypixel: {
          scene: "."
        }
      },
      { "index.js": "export const SCENE = \"root-marker\";\n" }
    );

    const bundle = await bundleApp(
      directory,
      `import contributions from "${PROJECT_CONTRIBUTIONS_MODULE_PREFIX}scene";\n` +
      "document.title = contributions[0].module.SCENE;\n",
      createProjectContributionsPlugin(
        new ProjectKinds([], new PackageResolver(directory.path("project"))),
        ["root-editor"]
      )
    );

    assert.match(bundle, /root-marker/);
  });

  test("refuses a field that does not name an export subpath", async() => {
    await using directory = await tempDirectory();
    await writePackage(
      directory.path("node_modules", "editor-a"),
      {
        name: "editor-a",
        exports: "./index.js",
        jollypixel: {
          scene: "scene.js"
        }
      },
      { "index.js": "export {};\n" }
    );

    assert.throws(
      () => findProjectContributions(["editor-a"], new PackageResolver(directory.root), "scene"),
      /"editor-a" must name an export subpath in "jollypixel.scene"/
    );
  });
});
