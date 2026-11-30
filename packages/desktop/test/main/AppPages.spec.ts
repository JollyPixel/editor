// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, it } from "node:test";

// Import Internal Dependencies
import {
  AppPages,
  type Desk,
  type PageCall,
  type PageContents,
  type PageIpc,
  type PageWindow
} from "../../src/main/AppPages.ts";
import type { DesktopCalls } from "../../src/ipc/pages.ts";

type Listener = (call: PageCall, ...args: unknown[]) => unknown;

class FakeContents implements PageContents {
  sent: [string, unknown[]][] = [];
  #url: string;

  constructor(
    url: string
  ) {
    this.#url = url;
  }

  send(
    channel: string,
    ...payload: unknown[]
  ): void {
    this.sent.push([channel, payload]);
  }

  getURL(): string {
    return this.#url;
  }
}

class FakePageWindow implements PageWindow {
  webContents = new FakeContents("file:///renderer/connections/index.html");
  #closed: (() => void)[] = [];

  on(
    _event: "closed",
    listener: () => void
  ): void {
    this.#closed.push(listener);
  }

  close(): void {
    for (const listener of this.#closed) {
      listener();
    }
  }
}

class FakeIpc implements PageIpc {
  #listeners = new Map<string, Listener>();

  handle(
    channel: string,
    listener: Listener
  ): void {
    this.#listeners.set(channel, listener);
  }

  async invoke(
    sender: PageContents,
    channel: string,
    ...args: unknown[]
  ): Promise<unknown> {
    const listener = this.#listeners.get(channel);
    assert.ok(listener, channel);

    return listener({ sender }, ...args);
  }
}

function projectsDesk(
  forgotten: string[]
): Desk<DesktopCalls["projects"]> {
  return {
    list: () => [],
    add() {},
    create() {},
    forget(slug) {
      forgotten.push(slug);
    },
    open() {}
  };
}

function servedPages(): {
  ipc: FakeIpc;
  pages: AppPages;
  window: FakePageWindow;
  forgotten: string[];
  written: string[];
} {
  const ipc = new FakeIpc();
  const pages = new AppPages(ipc);
  const window = new FakePageWindow();
  const forgotten: string[] = [];
  const written: string[] = [];
  pages.register(window);
  pages.serve("projects", projectsDesk(forgotten));
  pages.serveStudio("preferences", {
    read() {
      return {};
    },
    write(scope) {
      written.push(scope);
    }
  });

  return {
    ipc,
    pages,
    window,
    forgotten,
    written
  };
}

describe("AppPages", () => {
  it("answers each page the calls meant for it", async() => {
    const { ipc, window, forgotten, written } = servedPages();
    const studio = new FakeContents("http://127.0.0.1:4100/p/castle/");

    await ipc.invoke(window.webContents, "projects:forget", "castle");
    await ipc.invoke(studio, "preferences:write", "editor.scene", {});

    assert.deepEqual(forgotten, ["castle"]);
    assert.deepEqual(written, ["editor.scene"]);
  });

  it("refuses a studio page the app calls and an app page the studio calls", async() => {
    const { ipc, window, forgotten, written } = servedPages();
    const studio = new FakeContents("http://127.0.0.1:4100/p/castle/");

    await assert.rejects(
      ipc.invoke(studio, "projects:forget", "castle"),
      /"http:\/\/127\.0\.0\.1:4100\/p\/castle\/" cannot call "projects:forget"/
    );
    await assert.rejects(
      ipc.invoke(window.webContents, "preferences:write", "editor.scene", {}),
      /cannot call "preferences:write"/
    );
    assert.deepEqual(forgotten, []);
    assert.deepEqual(written, []);
  });

  it("answers a window call from any page with the desk of that page", async() => {
    const { ipc, pages, window } = servedPages();
    const studio = new FakeContents("http://127.0.0.1:4100/p/castle/");
    const ran: [string, PageContents][] = [];
    pages.serveAnyPage("frame", (sender) => {
      return {
        menu: () => [],
        run(id) {
          ran.push([id, sender]);
        }
      };
    });

    await ipc.invoke(window.webContents, "frame:run", "reload");
    await ipc.invoke(studio, "frame:run", "devtools");

    assert.deepEqual(ran, [
      ["reload", window.webContents],
      ["devtools", studio]
    ]);
  });

  it("refuses arguments a call does not take", async() => {
    const { ipc, window, forgotten } = servedPages();

    for (const args of [[], [42], [""], ["castle", "forest"]]) {
      await assert.rejects(
        ipc.invoke(window.webContents, "projects:forget", ...args),
        JSON.stringify(args)
      );
    }
    assert.deepEqual(forgotten, []);
  });

  it("broadcasts each event to the app pages still open", () => {
    const { pages, window } = servedPages();
    const closed = new FakePageWindow();
    pages.register(closed);
    closed.close();

    pages.broadcast("localServer", "status", { state: "starting" });

    assert.deepEqual(window.webContents.sent, [
      ["localServer:status", [{ state: "starting" }]]
    ]);
    assert.deepEqual(closed.webContents.sent, []);
  });
});
