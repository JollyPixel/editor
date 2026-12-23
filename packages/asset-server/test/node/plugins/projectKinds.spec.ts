// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  createProjectKindsPlugin,
  KindPackage,
  PackageResolver,
  ProjectFile,
  ProjectKinds,
  projectHandlersModule,
  PROJECT_HANDLERS_MODULE_ID
} from "#src/node.ts";
import {
  kindPackage,
  packageLoader
} from "../../helpers/kindPackages.ts";
import { writeKindPackage } from "../../helpers/packages.ts";
import { tempDirectory } from "../../helpers/tempDirectory.ts";
import { bundleApp } from "../../helpers/viteApp.ts";

describe("project kinds", () => {
  test("projectHandlersModule builds the handlers of each package with its options", async() => {
    const load = packageLoader({
      "@scope/kind-a": { ASSET_KINDS: kindPackage(["alpha"]) }
    });
    const project = new ProjectKinds(
      [await KindPackage.load("@scope/kind-a", { chunkSize: 8 }, load)],
      new PackageResolver(import.meta.dirname)
    );

    assert.strictEqual(
      projectHandlersModule(project),
      "import { builtInAssetKinds } from \"@jolly-pixel/asset-server\";\n" +
      "import { ASSET_KINDS as kinds0 } from \"@scope/kind-a\";\n" +
      "\n" +
      "export default function createHandlers() {\n" +
      "  return [\n" +
      "    ...kinds0.handlers({\"chunkSize\":8}),\n" +
      "    ...builtInAssetKinds()\n" +
      "  ];\n" +
      "}\n"
    );
  });

  test("the plugin bundles kind packages resolved from the project", async() => {
    await using directory = await tempDirectory();
    const project = directory.path("project");
    const packages = [
      [["project", "kinds", "local"], "local-kind", "local-marker"],
      [["host", "node_modules", "kind-b"], "kind-b", "fallback-marker"],
      [["packages", "kind-c"], "kind-c", "searched-marker"]
    ] as const;
    for (const [segments, name, marker] of packages) {
      await writeKindPackage(directory.path(...segments), name, marker);
    }
    await directory.write(
      "app/built-in.js",
      "export const builtInAssetKinds = () => [{ kind: \"texture\" }];\n"
    );
    const kinds = await ProjectKinds.load(
      new ProjectFile(project, {
        version: 1,
        kinds: {
          "./kinds/local": {},
          "kind-b": {},
          "kind-c": {}
        }
      }),
      {
        resolver: new PackageResolver(project, {
          fallbacks: [directory.path("host")],
          searchFolders: [directory.path("packages")]
        })
      }
    );

    const bundle = await bundleApp(
      directory,
      `import createHandlers from "${PROJECT_HANDLERS_MODULE_ID}";\n` +
      "document.title = JSON.stringify(createHandlers());\n",
      createProjectKindsPlugin(kinds),
      { "@jolly-pixel/asset-server": directory.path("app", "built-in.js") }
    );

    for (const [, , marker] of packages) {
      assert.ok(bundle.includes(marker), marker);
    }
  });
});
