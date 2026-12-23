// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  BINARY_KIND,
  TEXTURE_KIND,
  textureAssetKind,
  type AssetKindHandler
} from "#src/index.ts";
import type { CatalogCreateOptions } from "#src/client/index.ts";
import {
  bytes,
  text
} from "../helpers/bytes.ts";
import {
  counterHandler,
  linkContent,
  ownerHandler,
  tallyCounter,
  type CounterState
} from "../helpers/kinds.ts";
import { assetProject } from "../helpers/project.ts";

function pairedOwner(): AssetKindHandler {
  return {
    ...ownerHandler(),
    conversions: {
      ".pair": async(content) => {
        return {
          content: linkContent("converted-counter"),
          companions: [
            {
              id: "converted-counter",
              kind: "counter",
              content
            }
          ]
        };
      }
    }
  };
}

describe("catalog:create without content", () => {
  test("writes the default state of a kind, named or resolved from the path", async() => {
    await using project = await assetProject({ handlers: [textureAssetKind()] });
    const catalog = await project.connect();

    await catalog.create("a.bin", null, { kind: BINARY_KIND });
    await catalog.create("a.png", null, { kind: TEXTURE_KIND });
    await catalog.create("b.png", null);
    await project.backend.flush();

    assert.deepEqual(
      [...catalog.records()].map(({ path, kind }) => [path, kind]),
      [
        ["a.bin", BINARY_KIND],
        ["a.png", TEXTURE_KIND],
        ["b.png", TEXTURE_KIND]
      ]
    );
    assert.deepEqual(await project.files(), { "a.bin": "", "a.png": "", "b.png": "" });
  });

  test("links the existing companions a create names", async() => {
    await using project = await assetProject({ handlers: [ownerHandler(), counterHandler()] });
    const catalog = await project.connect();
    const counter = await catalog.create("shared.counter", bytes("7"));
    const companions = { counter };

    await catalog.create("duo.owner", null, { kind: "owner", companions });
    await assert.rejects(catalog.create("trio.owner", bytes(""), { companions }));
    await project.backend.flush();

    assert.deepEqual(await project.files(), { "shared.counter": "7", "duo.owner": counter });
  });
});

describe("catalog:create with content", () => {
  test("rejects content its kind cannot load without writing", async() => {
    await using project = await assetProject({
      handlers: [{
        ...counterHandler(),
        load(_state: CounterState, content: Uint8Array) {
          throw new Error(`"${text(content)}" is not a count`);
        }
      }]
    });
    const catalog = await project.connect();

    await assert.rejects(
      catalog.create("score.counter", bytes("four")),
      { message: "\"four\" is not a count" }
    );
    assert.strictEqual(project.backend.catalog.size, 0);
  });

  test("the kind's maxContentBytes caps a create and a replace, else the catalog's", async() => {
    await using project = await assetProject({
      handlers: [{ ...tallyCounter(), maxContentBytes: 4 }],
      catalog: {
        maxContentBytes: 2
      }
    });
    const catalog = await project.connect();

    const assetId = await catalog.create("fits.counter", bytes("1234"));
    await assert.rejects(
      catalog.create("over.counter", bytes("12345")),
      /Content of 5 bytes exceeds the 4 bytes limit/
    );
    await assert.rejects(
      catalog.create("over.bin", bytes("123")),
      /Content of 3 bytes exceeds the 2 bytes limit/
    );
    await assert.rejects(
      catalog.replace(assetId, bytes("|||||"), { from: ".tally" }),
      /Content of 5 bytes exceeds the 4 bytes limit/
    );
    await project.backend.flush();

    assert.deepEqual(await project.files(), { "fits.counter": "1234" });
  });
});

describe("catalog:create from another format", () => {
  test("writes the content the path's kind converted, telling the author each stage", async() => {
    await using project = await assetProject({ handlers: [tallyCounter()] });
    const catalog = await project.connect();
    const stages: string[] = [];
    function onProgress(
      stage: string
    ): void {
      stages.push(stage);
    }

    const assetId = await catalog.create("score.counter", bytes("||||"), { from: ".tally", onProgress });
    await catalog.create("plain.counter", bytes("2"), { onProgress });
    await project.backend.flush();

    assert.deepEqual(stages, ["converting", "writing", "writing"]);
    assert.strictEqual(catalog.record(assetId)?.kind, "counter");
    assert.deepEqual(await project.files(), { "score.counter": "4", "plain.counter": "2" });
  });

  test("rejects an unknown format and content the conversion refuses", async() => {
    await using project = await assetProject({ handlers: [tallyCounter()] });
    const catalog = await project.connect();

    const refused: [content: string, options: CatalogCreateOptions, message: string][] = [
      ["4", { from: ".txt" }, "Asset kind \"counter\" cannot be created from \".txt\" content."],
      ["four", { from: ".tally", kind: "counter" }, "not a tally"]
    ];
    for (const [content, options, message] of refused) {
      await assert.rejects(
        catalog.create("score.counter", bytes(content), options),
        { message }
      );
    }
    assert.strictEqual(project.backend.catalog.size, 0);
  });

  test("writes converted companions next to the asset and links them", async() => {
    await using project = await assetProject({ handlers: [pairedOwner(), counterHandler()] });
    const catalog = await project.connect();

    await catalog.create("duo.owner", bytes("5"), { from: ".pair" });
    await project.backend.flush();

    const counter = [...catalog.records()].find(({ path }) => path === "duo.counter");
    assert.strictEqual(counter?.kind, "counter");
    assert.deepEqual(await project.files(), { "duo.counter": "5", "duo.owner": counter.id });
  });
});
