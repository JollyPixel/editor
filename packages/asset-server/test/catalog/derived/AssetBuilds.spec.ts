// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  UnbuildableAssetError,
  type AssetKindHandler
} from "#src/index.ts";
import { UnknownAssetError } from "#src/storage/writer/errors/UnknownAssetError.ts";
import {
  ARCHIVE_ACTOR,
  archiveProject
} from "../../helpers/archive.ts";
import { text } from "../../helpers/bytes.ts";
import {
  liveLinkHandler,
  tileHandler,
  type LinkCommand,
  type LinkState,
  type TileState
} from "../../helpers/kinds.ts";

interface BuiltLinks {
  readonly handler: AssetKindHandler<LinkState, LinkCommand>;
  builds: number;
}

function builtLinks(
  type?: string
): BuiltLinks {
  const links: BuiltLinks = {
    handler: {
      ...liveLinkHandler(),
      build: {
        type,
        build(state): Promise<Uint8Array> {
          links.builds++;

          return Promise.resolve(
            new TextEncoder().encode(state.targets.join("+").toUpperCase())
          );
        }
      }
    },
    builds: 0
  };

  return links;
}

function builtTiles() {
  return {
    ...tileHandler(),
    build: {
      build: (state: TileState) => Promise.resolve(
        new TextEncoder().encode(JSON.stringify([...state.tiles]))
      )
    }
  };
}

describe("AssetBuilds", () => {
  test("builds the stored content of a closed asset", async() => {
    const links = builtLinks();
    await using project = await archiveProject({ handlers: [links.handler] });
    const map = await project.link("map.link", "grass", "sand");

    const built = (await project.backend.builds.build(map)).unwrap();

    assert.strictEqual(text(built.bytes), "GRASS+SAND");
    assert.strictEqual(built.type, "text/plain; charset=utf-8");
  });

  test("reports the kind's dependencies unless the build names its own", async() => {
    const links = builtLinks();
    const grass = { id: "grass", kind: "tile" };
    const trimmed: typeof links.handler = {
      ...links.handler,
      dependencies: () => [grass, { id: "note", kind: "tile" }]
    };
    await using all = await archiveProject({ handlers: [trimmed] });
    const full = (await all.backend.builds.build(await all.link("map.link", "grass"))).unwrap();
    assert.deepEqual(full.dependencies.map(({ id }) => id), ["grass", "note"]);

    assert.ok(trimmed.build);
    await using some = await archiveProject({
      handlers: [{
        ...trimmed,
        build: {
          ...trimmed.build,
          dependencies: () => [grass]
        }
      }]
    });
    const built = (await some.backend.builds.build(await some.link("map.link", "grass"))).unwrap();

    assert.deepEqual(built.dependencies, [grass]);
  });

  test("serves a build under the media type its hook declares", async() => {
    const links = builtLinks("text/javascript");
    await using project = await archiveProject({ handlers: [links.handler] });
    const map = await project.link("map.link", "grass");

    const built = (await project.backend.builds.build(map)).unwrap();

    assert.strictEqual(built.type, "text/javascript");
  });

  test("builds the live state of an open asset before it is saved", async() => {
    const links = builtLinks();
    await using project = await archiveProject({ handlers: [links.handler] });
    const map = await project.link("map.link", "grass");
    await project.editLive(map, "stone");

    const built = (await project.backend.builds.build(map)).unwrap();

    assert.strictEqual(text(built.bytes), "STONE");
  });

  test("builds each revision once and keeps only the latest", async() => {
    const links = builtLinks();
    await using project = await archiveProject({ handlers: [links.handler] });
    const map = await project.link("map.link", "grass");
    const { builds } = project.backend;

    await Promise.all([
      builds.build(map),
      builds.build(map)
    ]);
    await builds.build(map);
    assert.strictEqual(links.builds, 1);

    await project.editLive(map, "stone");
    await project.backend.flush(map);
    const edited = (await builds.build(map)).unwrap();
    assert.strictEqual(text(edited.bytes), "STONE");
    assert.strictEqual(links.builds, 2);

    await project.editLive(map, "grass");
    await project.backend.flush(map);
    const reverted = (await builds.build(map)).unwrap();
    assert.strictEqual(text(reverted.bytes), "GRASS");
    assert.strictEqual(links.builds, 3);
  });

  test("builds a closed asset from its manifest and its stored parts", async() => {
    await using project = await archiveProject({ handlers: [builtTiles()] });
    const { writer, builds } = project.backend;
    const { assetId } = (await writer.create({
      path: "w.tiles",
      actor: ARCHIVE_ACTOR
    })).unwrap();
    await project.backend.flush(assetId);

    const built = (await builds.build(assetId)).unwrap();

    assert.strictEqual(text(built.bytes), "[[\"a\",\"grass\"]]");
  });

  test("builds a closed asset whose manifest lists a part without a file", async() => {
    await using project = await archiveProject({ handlers: [builtTiles()] });
    const { writer, builds } = project.backend;
    const { assetId } = (await writer.create({
      path: "w.tiles",
      data: new TextEncoder().encode("a"),
      actor: ARCHIVE_ACTOR
    })).unwrap();
    await project.backend.flush(assetId);

    const built = (await builds.build(assetId)).unwrap();

    assert.strictEqual(text(built.bytes), "[[\"a\",\"\"]]");
  });

  test("refuses a kind without a build", async() => {
    await using project = await archiveProject();
    const map = await project.link("map.link", "grass");

    const built = await project.backend.builds.build(map);

    assert.ok(!built.ok && built.val instanceof UnbuildableAssetError);
  });

  test("refuses an unknown asset", async() => {
    await using project = await archiveProject();

    const built = await project.backend.builds.build("missing");

    assert.ok(!built.ok && built.val instanceof UnknownAssetError);
  });
});
