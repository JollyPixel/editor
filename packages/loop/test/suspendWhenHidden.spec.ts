// Import Node.js Dependencies
import {
  describe,
  test,
  type TestContext
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  GameLoop,
  ManualFrameSource,
  suspendWhenHidden
} from "../src/index.ts";

// CONSTANTS
const kTarget = Object.create(null) as Element;

interface IntersectionEntry {
  isIntersecting: boolean;
}

interface ResizeEntry {
  contentRect: {
    width: number;
    height: number;
  };
}

interface ObserverSlot<TEntry> {
  notify: (entries: TEntry[]) => void;
  disconnected: boolean;
}

function observerSlot<TEntry>(): ObserverSlot<TEntry> {
  return {
    notify: () => undefined,
    disconnected: false
  };
}

function fakeObserver<TEntry>(
  slot: ObserverSlot<TEntry>
) {
  return class {
    readonly observe = () => undefined;

    constructor(
      callback: (entries: TEntry[]) => void
    ) {
      slot.notify = callback;
    }

    disconnect(): void {
      slot.disconnected = true;
    }
  };
}

function stubVisibility(
  context: TestContext
) {
  const intersection = observerSlot<IntersectionEntry>();
  const size = observerSlot<ResizeEntry>();

  const original = {
    IntersectionObserver: globalThis.IntersectionObserver,
    ResizeObserver: globalThis.ResizeObserver
  };
  Object.assign(globalThis, {
    IntersectionObserver: fakeObserver(intersection),
    ResizeObserver: fakeObserver(size)
  });
  context.after(() => {
    Object.assign(globalThis, original);
  });

  return {
    show: (visible: boolean) => intersection.notify([{ isIntersecting: visible }]),
    resize: (width: number, height: number) => size.notify([{ contentRect: { width, height } }]),
    get disconnected() {
      return intersection.disconnected && size.disconnected;
    }
  };
}

describe("Loop.suspendWhenHidden", () => {
  test("stops the loop while hidden and restarts it once visible", (context) => {
    const source = new ManualFrameSource();
    const loop = new GameLoop({ source });
    const visibility = stubVisibility(context);
    const session = new AbortController();
    loop.start({});

    suspendWhenHidden(loop, kTarget, session.signal);
    visibility.show(false);
    assert.equal(loop.running, false);
    assert.equal(source.running, false);

    visibility.show(true);
    assert.equal(loop.running, true);
    assert.equal(source.running, true);

    session.abort();
    assert.equal(visibility.disconnected, true);
  });

  test("stops the loop while the target has no size, as in a hidden frame", (context) => {
    const loop = new GameLoop({ source: new ManualFrameSource() });
    const visibility = stubVisibility(context);
    loop.start({});

    suspendWhenHidden(loop, kTarget, new AbortController().signal);
    visibility.show(true);
    visibility.resize(0, 0);
    assert.equal(loop.running, false);

    visibility.resize(640, 480);
    assert.equal(loop.running, true);
  });

  test("never starts a loop that was stopped by its owner", (context) => {
    const loop = new GameLoop({ source: new ManualFrameSource() });
    const visibility = stubVisibility(context);

    suspendWhenHidden(loop, kTarget, new AbortController().signal);
    visibility.show(true);

    assert.equal(loop.running, false);
  });

  test("leaves a loop restarted by its owner while hidden alone", (context) => {
    const loop = new GameLoop({ source: new ManualFrameSource() });
    const visibility = stubVisibility(context);
    loop.start({});

    suspendWhenHidden(loop, kTarget, new AbortController().signal);
    visibility.show(false);
    loop.start();

    assert.doesNotThrow(() => visibility.show(true));
    assert.equal(loop.running, true);
  });

  test("stops tracking loop restarts once aborted", (context) => {
    const loop = new GameLoop({ source: new ManualFrameSource() });
    stubVisibility(context);
    const session = new AbortController();

    suspendWhenHidden(loop, kTarget, session.signal);
    session.abort();

    assert.equal(loop.listenerCount("start"), 0);
  });
});
