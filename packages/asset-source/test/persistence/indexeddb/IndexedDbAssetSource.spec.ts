// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { IndexedDbAssetSource } from "#src/index.ts";
import {
  bytes,
  text
} from "../../helpers/bytes.ts";

describe("IndexedDbAssetSource", () => {
  test("a named database keeps its assets once closed and reopened", async(t) => {
    const name = crypto.randomUUID();
    const first = await IndexedDbAssetSource.open({ name });
    await first.write("maps/a.json", bytes("one"));
    first.close();
    await assert.rejects(() => first.write("b.png", bytes("x")));

    const second = await IndexedDbAssetSource.open({ name });
    t.after(() => second.close());
    const other = await IndexedDbAssetSource.open({
      name: crypto.randomUUID()
    });
    t.after(() => other.close());

    assert.deepEqual(await second.list(), ["maps/a.json"]);
    assert.strictEqual(text(await second.read("maps/a.json")), "one");
    assert.deepEqual(await other.list(), []);
  });

  test("copies the bytes before the write settles", async(t) => {
    const source = await IndexedDbAssetSource.open({
      name: crypto.randomUUID()
    });
    t.after(() => source.close());
    const data = bytes("one");

    const written = source.write("a.png", data);
    data.fill(0);
    await written;

    assert.strictEqual(text(await source.read("a.png")), "one");
  });

  test("destroy closes an open source and empties the database", {
    timeout: 1000
  }, async(t) => {
    const name = crypto.randomUUID();
    const source = await IndexedDbAssetSource.open({ name });
    t.after(() => source.close());
    await source.write("a.png", bytes("x"));

    await IndexedDbAssetSource.destroy({ name });
    await assert.rejects(() => source.write("b.png", bytes("y")));

    const reopened = await IndexedDbAssetSource.open({ name });
    t.after(() => reopened.close());
    assert.deepEqual(await reopened.list(), []);
  });
});
