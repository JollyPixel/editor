// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";

// Import Internal Dependencies
import { PROJECT_FILE_PATH } from "#src/index.ts";
import { ProjectFile } from "#src/node.ts";
import { tempDirectory } from "../../helpers/tempDirectory.ts";

describe("ProjectFile — reading", () => {
  test("reads a missing file as a project without kinds", async() => {
    await using directory = await tempDirectory();
    const file = await ProjectFile.read(directory.root);

    assert.strictEqual(file.path, directory.path(PROJECT_FILE_PATH));
    assert.deepEqual(file.data, { version: 1 });
    assert.strictEqual(file.kinds.size, 0);
  });

  test("keeps the host sections and drops the retired snapshot option of kinds", () => {
    const snapshot = { delay: 2_000, maxDelay: 30_000 };
    const file = ProjectFile.parse("project", JSON.stringify({
      version: 1,
      editors: ["editor-a"],
      kinds: {
        "kind-b": {
          tiles: { size: 16, snapshot },
          maps: { snapshot }
        },
        "kind-a": { size: 8, snapshot },
        "kind-c": {}
      }
    }));

    assert.deepEqual([...file.kinds], [
      ["kind-b", { tiles: { size: 16 }, maps: {} }],
      ["kind-a", { size: 8 }],
      ["kind-c", {}]
    ]);
    assert.deepEqual(file.data.editors, ["editor-a"]);
  });

  test("names the file when it is invalid", () => {
    const documents = [
      "{",
      "[]",
      JSON.stringify({ kinds: {} }),
      JSON.stringify({ version: 2 }),
      JSON.stringify({ version: 1, kinds: { "kind-a": 1 } })
    ];
    const root = path.resolve("project");
    for (const document of documents) {
      assert.throws(
        () => ProjectFile.parse(root, document),
        (error) => error instanceof TypeError &&
          error.message.includes(path.join(root, PROJECT_FILE_PATH)),
        document
      );
    }
  });
});

describe("ProjectFile — opening", () => {
  test("creates a missing file and never overwrites an existing one", async() => {
    await using directory = await tempDirectory();
    const data = { version: 1, kinds: { "kind-a": { size: 8 } } } as const;

    const created = await ProjectFile.open(directory.root, data);
    assert.deepEqual(created.data, data);
    assert.deepEqual(JSON.parse(await directory.read(PROJECT_FILE_PATH)), data);

    const reopened = await ProjectFile.readOrCreate(directory.root, { version: 1 });
    assert.deepEqual(reopened.data, data);
    assert.deepEqual(JSON.parse(await directory.read(PROJECT_FILE_PATH)), data);
  });

  test("opens in memory without reading or writing the root", async() => {
    await using directory = await tempDirectory();
    await directory.write(PROJECT_FILE_PATH, "{\"version\":1}");

    const file = await ProjectFile.open(
      directory.root,
      { version: 1, kinds: { "kind-a": {} } },
      { inMemory: true }
    );
    await file.replace({ editors: [] });

    assert.deepEqual([...file.kinds.keys()], ["kind-a"]);
    assert.deepEqual(file.data.editors, []);
    assert.strictEqual(await directory.read(PROJECT_FILE_PATH), "{\"version\":1}");
  });

  test("is stale only when the file on disk holds another document", async() => {
    await using directory = await tempDirectory();
    const file = await ProjectFile.readOrCreate(directory.root, { version: 1 });
    assert.strictEqual(await file.isStale(), false);

    const documents: [content: string, stale: boolean][] = [
      ["{ \"version\": 1 }\n", false],
      ["{\"version\":1,\"editors\":[]}", true],
      ["{", true]
    ];
    for (const [content, stale] of documents) {
      await directory.write(PROJECT_FILE_PATH, content);
      assert.strictEqual(await file.isStale(), stale, content);
    }

    await fs.rm(file.path);
    assert.strictEqual(await file.isStale(), true, "a missing file");
  });
});

describe("ProjectFile — replace", () => {
  test("writes its sections, keeps the file fresh and advances the revision", async() => {
    await using directory = await tempDirectory();
    const file = await ProjectFile.readOrCreate(directory.root, {
      version: 1,
      editors: ["editor-a"]
    });
    const initial = file.revision;
    assert.strictEqual((await ProjectFile.read(directory.root)).revision, initial);

    const sections = { kinds: { "kind-a": { size: 8 } }, game: { start: null } };
    await file.replace(sections);

    const reread = await ProjectFile.read(directory.root);
    const expected = { version: 1, editors: ["editor-a"], ...sections };
    assert.deepEqual(file.data, expected);
    assert.deepEqual(reread.data, expected);
    assert.strictEqual(await file.isStale(), false);
    assert.notStrictEqual(file.revision, initial);
    assert.strictEqual(reread.revision, file.revision);
  });

  test("tells each change once it is written, and no failed one", async() => {
    await using directory = await tempDirectory();
    const file = await ProjectFile.open(directory.root, { version: 1 });
    const written: unknown[] = [];
    file.on("changed", () => written.push(file.data.editors));

    await file.replace({ editors: ["editor-a"] });
    await assert.rejects(file.replace({ kinds: 1 }), TypeError);

    assert.deepEqual(written, [["editor-a"]]);
  });

  test("keeps the document and revision when a section is invalid or the write fails", async() => {
    await using directory = await tempDirectory();
    const file = await ProjectFile.readOrCreate(directory.root, { version: 1 });
    const initial = file.revision;

    await assert.rejects(
      file.replace({ game: { start: null }, kinds: { "kind-a": 1 } }),
      TypeError
    );
    await fs.mkdir(`${file.path}.tmp`);
    await assert.rejects(file.replace({ game: { start: null } }));

    assert.strictEqual(file.revision, initial);
    assert.deepEqual(file.data, { version: 1 });
    assert.strictEqual(await file.isStale(), false);
  });
});
