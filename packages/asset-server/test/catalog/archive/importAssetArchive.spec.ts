// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  ASSET_CREATED,
  AssetArchiveError,
  UnknownAssetKindError,
  importAssetArchive,
  planAssetImport,
  readAssetArchive,
  type AssetArchive,
  type ImportConflictPolicy
} from "#src/index.ts";
import {
  exportedArchive,
  zipArchive
} from "../../helpers/archive.ts";
import { ACTOR } from "../../helpers/backend.ts";
import { bytes } from "../../helpers/bytes.ts";
import {
  linkReference,
  tileHandler
} from "../../helpers/kinds.ts";
import {
  assetProject,
  type AssetProject
} from "../../helpers/project.ts";

function buildArchive(
  files: Record<string, string>,
  kind = "link"
): AssetArchive {
  const entries = Object.entries(files);

  return readAssetArchive(zipArchive(
    {
      version: 1,
      assets: entries.map(([id]) => {
        return { id, kind, path: `${id}.link` };
      })
    },
    Object.fromEntries(entries.map(([id, content]) => [`${id}.link`, bytes(content)]))
  )).unwrap();
}

function importArchive(
  project: AssetProject,
  archive: AssetArchive,
  onConflict: ImportConflictPolicy
) {
  return importAssetArchive(project.backend, archive, { onConflict, actor: ACTOR });
}

async function createdCount(
  project: AssetProject,
  assetId: string
): Promise<number> {
  return (await project.eventStore.reader.list(assetId))
    .filter((event) => event.eventType === ASSET_CREATED)
    .length;
}

describe("planAssetImport", () => {
  test("partitions live and fresh ids", async() => {
    await using origin = await assetProject();
    const texture = await origin.link("texture.link");
    const map = await origin.link("map.link", texture);
    await using target = await assetProject();
    await target.create("renamed.link", "", texture);

    const plan = planAssetImport(target.backend, await exportedArchive(origin, map)).unwrap();

    assert.deepEqual(plan, {
      root: { id: map, kind: "link" },
      live: [{ id: texture, kind: "link", path: "renamed.link" }],
      fresh: [{ id: map, kind: "link", path: "map.link" }],
      sharedDependents: [],
      incompatible: []
    });
  });

  test("names a dependent outside the archive", async() => {
    await using project = await assetProject();
    const texture = await project.link("texture.link");
    const map = await project.link("map.link", texture);
    const other = await project.link("other.link", texture);

    const plan = planAssetImport(project.backend, await exportedArchive(project, map)).unwrap();

    assert.deepEqual(plan.sharedDependents, [
      {
        id: texture,
        kind: "link",
        path: "texture.link",
        dependents: [{ id: other, kind: "link", path: "other.link" }]
      }
    ]);
  });

  test("rejects an unknown kind and names an asset whose document is corrupt", async() => {
    await using project = await assetProject();

    const unknown = planAssetImport(project.backend, buildArchive({ a: "x" }, "hologram"));
    const corrupt = planAssetImport(project.backend, buildArchive({ a: "!" }));

    assert.ok(unknown.val instanceof UnknownAssetKindError);
    assert.ok(corrupt.val instanceof AssetArchiveError);
    assert.strictEqual(corrupt.val.rejection, "unreadable-asset");
    assert.strictEqual(corrupt.val.assetId, "a");
  });
});

describe("importAssetArchive", () => {
  test("an existing id of another kind is planned, refused by keep and replace, and copied", async() => {
    await using project = await assetProject();
    await project.create("a.png", "png", "a");
    const archive = buildArchive({ a: "" });

    assert.deepEqual(planAssetImport(project.backend, archive).unwrap().incompatible, [
      { id: "a", kind: "binary", path: "a.png" }
    ]);
    for (const onConflict of ["keep", "replace"] as const) {
      const { val } = await importArchive(project, archive, onConflict);

      assert.ok(val instanceof AssetArchiveError, onConflict);
      assert.strictEqual(val.rejection, "kind-mismatch");
      assert.strictEqual(val.assetId, "a");
    }
    assert.strictEqual(project.backend.catalog.size, 1);

    const report = (await importArchive(project, archive, "copy")).unwrap();
    assert.strictEqual(project.backend.catalog.record("a")?.kind.value, "binary");
    assert.strictEqual(report.created[0].kind, "link");
    assert.notStrictEqual(report.created[0].id, "a");
  });

  test("copy rejects a kind that cannot rebind internal references", async() => {
    await using project = await assetProject();
    const target = await project.link("target.link");
    const map = await project.link("map.link", target);
    const archive = await exportedArchive(project, map);
    delete project.backend.kinds.get("link").rebind;

    const { val } = await importArchive(project, archive, "copy");

    assert.ok(val instanceof AssetArchiveError);
    assert.strictEqual(val.assetId, map);
    assert.strictEqual(project.backend.catalog.size, 2);
  });

  test("copies the archive graph with new ids and leaves originals", async() => {
    await using project = await assetProject();
    const texture = await project.link("texture.link");
    const map = await project.link("map.link", texture);

    const report = (await importArchive(
      project,
      await exportedArchive(project, map),
      "copy"
    )).unwrap();
    const [copiedTexture, copiedMap] = report.created;
    const { dependencies } = project.backend.catalog;

    assert.strictEqual(new Set([texture, map, copiedTexture.id, copiedMap.id]).size, 4);
    assert.deepEqual(report.root, { id: copiedMap.id, kind: "link" });
    assert.deepEqual(dependencies.listDependencies(copiedMap.id), [linkReference(copiedTexture.id)]);
    assert.deepEqual(dependencies.listDependencies(map), [linkReference(texture)]);
    assert.strictEqual(await project.read(copiedMap.path), copiedTexture.id);
    assert.deepEqual(report.failed, []);
  });

  test("creates every asset under its archived id, suffixing an occupied path", async() => {
    await using origin = await assetProject();
    const texture = await origin.link("texture.link");
    const map = await origin.link("maps/overworld.link", texture);
    await using target = await assetProject();
    await target.link("texture.link", "squatter");

    const report = (await importArchive(
      target,
      await exportedArchive(origin, map),
      "keep"
    )).unwrap();

    assert.deepEqual(report, {
      root: { id: map, kind: "link" },
      created: [
        { id: texture, kind: "link", path: "texture-2.link" },
        { id: map, kind: "link", path: "maps/overworld.link" }
      ],
      replaced: [],
      kept: [],
      failed: []
    });
    assert.deepEqual(await target.files(), {
      "texture.link": "squatter",
      "texture-2.link": "",
      "maps/overworld.link": texture
    });
    assert.deepEqual(
      target.backend.catalog.dependencies.listDependencies(map),
      [linkReference(texture)]
    );
  });

  test("keep leaves live assets alone and replace rewrites them at their current path", async() => {
    await using project = await assetProject();
    const map = await project.link("map.link", "one");
    const archive = await exportedArchive(project, map);
    await project.update(map, "two");
    await project.rename(map, "moved.link");
    await project.backend.flush();
    const live = [{ id: map, kind: "link", path: "moved.link" }];

    const keeping = (await importArchive(project, archive, "keep")).unwrap();
    assert.deepEqual(keeping.kept, live);
    assert.deepEqual(keeping.created, []);
    assert.deepEqual(await project.files(), { "moved.link": "two" });

    const replacing = (await importArchive(project, archive, "replace")).unwrap();
    assert.deepEqual(replacing.replaced, live);
    assert.deepEqual(await project.files(), { "moved.link": "one" });
    assert.strictEqual(await createdCount(project, map), 1);
  });

  test("writes nothing when the pre-flight fails", async() => {
    await using project = await assetProject();

    const report = await importArchive(project, buildArchive({ good: "", bad: "!" }), "replace");

    assert.strictEqual(report.ok, false);
    assert.strictEqual(project.backend.catalog.size, 0);
  });

  test("reports each asset that could not be written and imports the rest", async(t) => {
    await using project = await assetProject();
    const { writer } = project.backend;
    const create = writer.create.bind(writer);
    t.mock.method(writer, "create", (input: Parameters<typeof create>[0]) => create(
      input.assetId === "bad" ? { ...input, path: "../bad.link" } : input
    ));

    const report = (await importArchive(project, buildArchive({ bad: "", good: "" }), "keep")).unwrap();

    assert.deepEqual(report.created.map(({ id }) => id), ["good"]);
    assert.deepEqual(report.failed.map(({ id, path }) => [id, path]), [["bad", "bad.link"]]);
  });

  test("carries part files into another project and beside a copied manifest", async() => {
    await using origin = await assetProject({ handlers: [tileHandler()] });
    await using target = await assetProject({ handlers: [tileHandler()] });
    (await origin.backend.writer.create({
      path: "w.tiles",
      data: bytes("a,b"),
      parts: new Map([["a", bytes("grass")], ["b", bytes("sand")]]),
      actor: ACTOR
    })).unwrap();
    const archive = await exportedArchive(origin);
    const files = {
      "w.tiles": "a,b",
      "w.tiles.parts/a.tile": "grass",
      "w.tiles.parts/b.tile": "sand"
    };

    (await importArchive(target, archive, "replace")).unwrap();
    assert.deepEqual(await target.files(), files);

    (await importArchive(target, archive, "copy")).unwrap();
    assert.deepEqual(await target.files(), {
      ...files,
      "w-2.tiles": "a,b",
      "w-2.tiles.parts/a.tile": "grass",
      "w-2.tiles.parts/b.tile": "sand"
    });
  });

  test("carries a manifest without the part file it is missing", async() => {
    await using origin = await assetProject({ handlers: [tileHandler()] });
    await using target = await assetProject({ handlers: [tileHandler()] });
    (await origin.backend.writer.create({
      path: "w.tiles",
      data: bytes("a,b"),
      parts: new Map([["a", bytes("grass")], ["b", bytes("sand")]]),
      actor: ACTOR
    })).unwrap();
    await origin.backend.flush();
    await origin.source.delete("w.tiles.parts/b.tile");

    (await importArchive(target, await exportedArchive(origin), "replace")).unwrap();

    assert.deepEqual(await target.files(), {
      "w.tiles": "a,b",
      "w.tiles.parts/a.tile": "grass"
    });
  });
});
