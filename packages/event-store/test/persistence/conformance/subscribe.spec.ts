// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import type { Event } from "#src/index.ts";
import {
  append,
  appendInput,
  backends
} from "../../helpers/backends.ts";

for (const backend of backends) {
  describe(`${backend.name} — subscribe`, () => {
    test("notifies each listener before the append resolves, until it unsubscribes", async() => {
      await using store = await backend.create();
      const seen: Event[] = [];
      const prefixed: Event[] = [];
      const unsubscribe = store.subscribe((event) => seen.push(event));
      store.subscribe((event) => prefixed.push(event), { eventTypePrefix: "asset." });

      const created = await append(store, "a1", {}, "asset.created");
      assert.deepEqual(seen, [created]);
      const stroke = await append(store, "a1");
      unsubscribe();
      const updated = await append(store, "a1", {}, "asset.updated");

      assert.deepEqual(seen, [created, stroke]);
      assert.deepEqual(prefixed, [created, updated]);
    });

    test("reports a rejected append to the rejection listeners alone, until detached", async() => {
      await using store = await backend.create();
      const seen: Event[] = [];
      const rejections: unknown[] = [];
      store.subscribe((event) => seen.push(event));
      const unsubscribe = store.subscribeRejections(
        (error, input) => rejections.push({ error, input })
      );
      const input = appendInput("a1", 1n);

      const accepted = await append(store, "a1");
      const { val: error } = await store.writer.append(input);
      unsubscribe();
      await store.writer.append(input);

      assert.deepEqual(seen, [accepted]);
      assert.deepEqual(rejections, [{ error, input }]);
    });
  });
}
