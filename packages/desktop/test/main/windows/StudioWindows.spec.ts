// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, it } from "node:test";

// Import Internal Dependencies
import {
  projectPage,
  StudioWindows,
  type StudioWindow
} from "../../../src/main/windows/StudioWindows.ts";

// CONSTANTS
const kLocal = "persist:local";

class FakeWindow implements StudioWindow {
  url: URL;
  partition: string;
  loaded = Promise.resolve();
  focused = 0;
  #closed: (() => void)[] = [];

  constructor(
    url: URL,
    partition: string
  ) {
    this.url = url;
    this.partition = partition;
  }

  focus(): void {
    this.focused++;
  }

  onClosed(
    listener: () => void
  ): void {
    this.#closed.push(listener);
  }

  navigate(
    url: string
  ): void {
    this.url = new URL(url);
  }

  close(): void {
    for (const listener of this.#closed) {
      listener();
    }
  }
}

function createWindows(): { windows: StudioWindows; created: FakeWindow[]; } {
  const created: FakeWindow[] = [];
  const windows = new StudioWindows((url, partition) => {
    const window = new FakeWindow(url, partition);
    created.push(window);

    return window;
  });

  return {
    windows,
    created
  };
}

describe("StudioWindows", () => {
  it("focuses the window already showing a project instead of opening another", async() => {
    const { windows, created } = createWindows();
    const castle = projectPage(new URL("http://127.0.0.1:4100/"), "Castle 2");

    await windows.open(castle, kLocal);
    await windows.open(new URL("http://127.0.0.1:4100/p/Castle%202/"), kLocal);

    assert.equal(castle.href, "http://127.0.0.1:4100/p/Castle%202/");
    assert.equal(created.length, 1);
    assert.equal(created[0].focused, 1);
  });

  it("opens the projects page and each project of a server in their own window", async() => {
    const { windows, created } = createWindows();

    await windows.open(new URL("http://127.0.0.1:4100/"), kLocal);
    await windows.open(new URL("http://127.0.0.1:4100/p/castle/"), kLocal);
    await windows.open(new URL("http://127.0.0.1:4100/p/forest/"), kLocal);
    await windows.open(new URL("https://studio.example.com/team/p/castle/"), kLocal);

    assert.equal(created.length, 4);
  });

  it("finds a project through the page its window navigated to", async() => {
    const { windows, created } = createWindows();
    await windows.open(new URL("https://studio.example.com/team/"), kLocal);

    created[0].navigate("https://studio.example.com/team/p/castle/assets/hero");
    await windows.open(new URL("https://studio.example.com/team/p/castle/"), kLocal);
    await windows.open(new URL("https://studio.example.com/team/"), kLocal);

    assert.equal(created.length, 2);
    assert.equal(created[0].focused, 1);
  });

  it("opens a page in its own window for each session", async() => {
    const { windows, created } = createWindows();
    const url = new URL("http://127.0.0.1:4100/");

    await windows.open(url, kLocal);
    await windows.open(url, "persist:remote-1");

    assert.equal(created.length, 2);
  });

  it("opens a new window once the previous one closed", async() => {
    const { windows, created } = createWindows();
    const url = new URL("http://127.0.0.1:4100/");

    await windows.open(url, kLocal);
    created[0].close();
    await windows.open(url, kLocal);

    assert.equal(created.length, 2);
  });
});
