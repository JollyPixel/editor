// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, it } from "node:test";

// Import Internal Dependencies
import {
  StudioWindows,
  type StudioWindow
} from "../../src/main/StudioWindows.ts";

class FakeWindow implements StudioWindow {
  url: URL;
  loaded = Promise.resolve();
  focused = 0;
  #closed: (() => void)[] = [];

  constructor(
    url: URL
  ) {
    this.url = url;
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
  const windows = new StudioWindows((url) => {
    const window = new FakeWindow(url);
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

    await windows.open(new URL("http://127.0.0.1:4100/p/castle/"));
    await windows.open(new URL("http://127.0.0.1:4100/p/castle/"));

    assert.equal(created.length, 1);
    assert.equal(created[0].focused, 1);
  });

  it("opens the projects page and each project of a server in their own window", async() => {
    const { windows, created } = createWindows();

    await windows.open(new URL("http://127.0.0.1:4100/"));
    await windows.open(new URL("http://127.0.0.1:4100/p/castle/"));
    await windows.open(new URL("http://127.0.0.1:4100/p/forest/"));
    await windows.open(new URL("https://studio.example.com/team/p/castle/"));

    assert.equal(created.length, 4);
  });

  it("finds a project through the page its window navigated to", async() => {
    const { windows, created } = createWindows();
    await windows.open(new URL("https://studio.example.com/team/"));

    created[0].navigate("https://studio.example.com/team/p/castle/assets/hero");
    await windows.open(new URL("https://studio.example.com/team/p/castle/"));
    await windows.open(new URL("https://studio.example.com/team/"));

    assert.equal(created.length, 2);
    assert.equal(created[0].focused, 1);
  });

  it("opens a new window once the previous one closed", async() => {
    const { windows, created } = createWindows();
    const url = new URL("http://127.0.0.1:4100/");

    await windows.open(url);
    created[0].close();
    await windows.open(url);

    assert.equal(created.length, 2);
  });
});
