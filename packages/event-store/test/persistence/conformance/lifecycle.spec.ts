// Import Node.js Dependencies
import { test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  EventLogClosedError,
  type EventStore
} from "#src/index.ts";
import {
  append,
  appendInput,
  backends,
  tagInput
} from "../../helpers/backends.ts";

for (const backend of backends) {
  test(`${backend.name} — every member fails once scope exit closed the store, except close`, async() => {
    let closed: EventStore;
    {
      await using store = await backend.create();
      await append(store, "a1");
      closed = store;
    }
    const { reader, tags, writer } = closed;
    const members = [
      () => reader.get("a1", 1),
      () => reader.list("a1"),
      () => reader.listAll(),
      () => reader.iterateAll().next(),
      () => reader.listFromCheckpoints({ checkpointEventTypes: [] }),
      () => closed.compact({ checkpointEventTypes: ["stroke"] }),
      () => tags.get("a1", "v1"),
      () => tags.list(),
      () => tags.delete("a1", "v1")
    ];

    await closed.close();
    assert.ok((await writer.append(appendInput("a1"))).val instanceof EventLogClosedError);
    assert.ok((await tags.create(tagInput("a1", "v1"))).val instanceof EventLogClosedError);
    for (const member of members) {
      await assert.rejects(member, EventLogClosedError, String(member));
    }
  });
}
