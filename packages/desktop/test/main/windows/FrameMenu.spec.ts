// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, it } from "node:test";

// Import Internal Dependencies
import {
  FrameMenu,
  type FramePage
} from "../../../src/main/windows/FrameMenu.ts";

class FakePage implements FramePage {
  calls: string[];

  constructor(
    calls: string[]
  ) {
    this.calls = calls;
  }

  reload(): void {
    this.calls.push("reload");
  }

  toggleDevTools(): void {
    this.calls.push("devtools");
  }
}

function frameMenu(
  calls: string[]
): FrameMenu {
  return new FrameMenu({
    connections: {
      show: () => calls.push("connections")
    },
    server: {
      show: () => calls.push("server")
    },
    quit: () => calls.push("quit")
  });
}

describe("FrameMenu", () => {
  it("runs each listed item on the app or on the page that opened the menu", async() => {
    const calls: string[] = [];
    const desk = frameMenu(calls).pageDesk(new FakePage(calls));

    const entries = await desk.menu();
    for (const entry of entries) {
      if (entry !== "separator") {
        await desk.run(entry.id);
      }
    }

    assert.deepEqual(entries.map((entry) => (
      entry === "separator" ? entry : entry.label
    )), [
      "Connections",
      "Local server",
      "separator",
      "Reload",
      "Developer tools",
      "separator",
      "Quit"
    ]);
    assert.deepEqual(calls, [
      "connections",
      "server",
      "reload",
      "devtools",
      "quit"
    ]);
  });

  it("refuses an item it does not list", () => {
    const calls: string[] = [];
    const desk = frameMenu(calls).pageDesk(new FakePage(calls));

    assert.throws(() => desk.run("format-disk"), /No menu item "format-disk"/);
    assert.deepEqual(calls, []);
  });
});
