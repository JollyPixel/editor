// Import Node.js Dependencies
import {
  afterEach,
  beforeEach,
  describe,
  mock,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { LogQueue } from "../../src/feedback/LogQueue.ts";

function filledQueue(
  contents: string[],
  options?: ConstructorParameters<typeof LogQueue>[0]
): LogQueue {
  const queue = new LogQueue(options);
  for (const content of contents) {
    queue.push(content);
  }

  return queue;
}

function readContents(
  queue: LogQueue
): string[] {
  return queue.entries.map((entry) => String(entry.content));
}

function recordSizes(
  queue: LogQueue
): number[] {
  const sizes: number[] = [];
  queue.subscribe((entries) => sizes.push(entries.length));

  return sizes;
}

describe("LogQueue", () => {
  beforeEach(() => {
    mock.timers.enable({ apis: ["setTimeout", "Date"] });
  });

  afterEach(() => {
    mock.timers.reset();
  });

  test("keeps the newest entry first, up to the cap", () => {
    const contents = ["first", "second", "third"];

    assert.deepStrictEqual(readContents(filledQueue(contents)), ["third", "second", "first"]);
    assert.deepStrictEqual(readContents(filledQueue(contents, { max: 2 })), ["third", "second"]);
    assert.deepStrictEqual(readContents(filledQueue(contents, { max: 0 })), []);
  });

  test("stamps each entry and expires it after its own grace period", () => {
    const queue = filledQueue(["first"], { gracePeriod: 1_000 });
    mock.timers.tick(400);
    queue.push("second");
    assert.deepStrictEqual(queue.entries.map((entry) => entry.createdAt), [400, 0]);

    mock.timers.tick(600);
    assert.deepStrictEqual(readContents(queue), ["second"]);

    mock.timers.tick(400);
    assert.deepStrictEqual(readContents(queue), []);
  });

  test("dismisses a known entry once", () => {
    const queue = filledQueue(["first", "second"]);
    const sizes = recordSizes(queue);
    const { id } = queue.entries[1];
    queue.dismiss(id);
    queue.dismiss(id);
    queue.dismiss("log-unknown");

    assert.deepStrictEqual(readContents(queue), ["second"]);
    assert.deepStrictEqual(sizes, [1]);
  });

  test("notifies subscribers until they unsubscribe", () => {
    const queue = new LogQueue();
    const seen: string[][] = [];
    const unsubscribe = queue.subscribe(() => seen.push(readContents(queue)));
    queue.push("first");
    unsubscribe();
    queue.push("second");

    assert.deepStrictEqual(seen, [["first"]]);
  });

  test("clears every entry, notifying only when there was one", () => {
    const queue = filledQueue(["first", "second"]);
    const sizes = recordSizes(queue);
    queue.clear();
    queue.clear();

    assert.deepStrictEqual(readContents(queue), []);
    assert.deepStrictEqual(sizes, [0]);
  });

  test("drops entries and listeners on dispose", () => {
    const queue = new LogQueue();
    const sizes = recordSizes(queue);
    queue.push("first");
    queue.dispose();
    queue.push("second");

    assert.deepStrictEqual(sizes, [1]);
  });
});
