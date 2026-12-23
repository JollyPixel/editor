// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  UnbuildableAssetError,
  type AssetBuild
} from "#src/index.ts";
import { UnknownAssetError } from "#src/storage/writer/errors/UnknownAssetError.ts";
import {
  bytes,
  text
} from "../../helpers/bytes.ts";
import {
  linkReference,
  liveLinkHandler,
  tileHandler,
  type LinkState,
  type TileState
} from "../../helpers/kinds.ts";
import {
  assetProject,
  type AssetProject
} from "../../helpers/project.ts";

function builtLinks(
  overrides: Partial<AssetBuild<LinkState>> = {}
) {
  const links = {
    builds: 0,
    handler: {
      ...liveLinkHandler(),
      build: {
        async build(state: LinkState) {
          links.builds++;

          return bytes(state.targets.join("+").toUpperCase());
        },
        ...overrides
      }
    }
  };

  return links;
}

async function buildText(
  project: AssetProject,
  assetId: string
): Promise<string> {
  return text((await project.backend.builds.build(assetId)).unwrap().bytes);
}

describe("AssetBuilds", () => {
  test("builds a closed asset under its extension's type with the kind's dependencies", async() => {
    await using project = await assetProject({ handlers: [builtLinks().handler] });
    const map = await project.link("map.link", "grass", "sand");

    assert.deepEqual((await project.backend.builds.build(map)).unwrap(), {
      type: "text/plain; charset=utf-8",
      bytes: bytes("GRASS+SAND"),
      dependencies: [linkReference("grass"), linkReference("sand")]
    });
  });

  test("a build may declare its own media type and dependencies", async() => {
    const { handler } = builtLinks({
      type: "text/javascript",
      dependencies: () => [linkReference("grass")]
    });
    await using project = await assetProject({ handlers: [handler] });
    const map = await project.link("map.link", "grass", "sand");

    const built = (await project.backend.builds.build(map)).unwrap();

    assert.strictEqual(built.type, "text/javascript");
    assert.deepEqual(built.dependencies, [linkReference("grass")]);
  });

  test("builds the live state of an open asset before it is saved", async() => {
    await using project = await assetProject({ handlers: [builtLinks().handler] });
    const map = await project.link("map.link", "grass");
    await project.editLive(map, "stone");

    assert.strictEqual(await buildText(project, map), "STONE");
  });

  test("builds each saved or unsaved revision once and keeps only the latest", async() => {
    const links = builtLinks();
    await using project = await assetProject({ handlers: [links.handler] });
    const map = await project.link("map.link", "grass");

    await Promise.all([buildText(project, map), buildText(project, map)]);
    await buildText(project, map);
    assert.strictEqual(links.builds, 1);

    for (const [target, builds] of [["stone", 2], ["sand", 4], ["grass", 6]] as const) {
      await project.editLive(map, target);
      assert.strictEqual(await buildText(project, map), target.toUpperCase(), "unsaved");
      assert.strictEqual(await buildText(project, map), target.toUpperCase());
      assert.strictEqual(links.builds, builds);

      await project.backend.flush(map);
      assert.strictEqual(await buildText(project, map), target.toUpperCase(), "saved");
      assert.strictEqual(links.builds, builds + 1);
    }
  });

  test("an edit made during a build gets its own build, which the outdated one does not replace", async() => {
    const gate = Promise.withResolvers<void>();
    const built: string[] = [];
    const { handler } = builtLinks({
      async build(state) {
        const target = state.targets.join("+");
        built.push(target);
        if (target === "grass") {
          await gate.promise;
        }

        return bytes(target);
      }
    });
    await using project = await assetProject({ handlers: [handler] });
    const map = await project.link("map.link", "grass");
    await project.backend.flush(map);

    const first = buildText(project, map);
    await project.editLive(map, "stone");
    assert.strictEqual(await buildText(project, map), "stone");
    gate.resolve();
    assert.strictEqual(await first, "grass");

    assert.strictEqual(await buildText(project, map), "stone");
    assert.deepEqual(built, ["grass", "stone"]);
  });

  test("builds a closed asset from its manifest and its stored parts, if any", async() => {
    await using project = await assetProject({
      handlers: [{
        ...tileHandler(),
        build: {
          build: async(state: TileState) => bytes(JSON.stringify([...state.tiles]))
        }
      }]
    });
    const stored = await project.create("stored.tiles");
    const missing = await project.create("missing.tiles", "a");
    await project.backend.flush();

    assert.strictEqual(await buildText(project, stored.assetId), "[[\"a\",\"grass\"]]");
    assert.strictEqual(await buildText(project, missing.assetId), "[[\"a\",\"\"]]");
  });

  test("reports a failing build, a kind without a build and an unknown asset", async() => {
    const failing = builtLinks({
      build: () => Promise.reject(new Error("no space"))
    });
    await using broken = await assetProject({ handlers: [failing.handler] });
    await using project = await assetProject();

    const failed = await broken.backend.builds.build(await broken.link("map.link"));
    const unbuildable = await project.backend.builds.build(await project.link("map.link"));
    const unknown = await project.backend.builds.build("missing");

    assert.strictEqual((failed.val as Error).message, "no space");
    assert.ok(unbuildable.val instanceof UnbuildableAssetError);
    assert.ok(unknown.val instanceof UnknownAssetError);
  });
});
