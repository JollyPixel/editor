// Import Node.js Dependencies
import {
  afterEach,
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";

// Import Third-party Dependencies
import {
  MemoryStorageAdapter,
  type StorageAdapter
} from "@jolly-pixel/ui";

// Import Internal Dependencies
import {
  mountConsole,
  type EditorConsole
} from "#src/console/mountConsole.ts";
import { submit } from "../helpers/console/submit.ts";

// CONSTANTS
const kMounted: EditorConsole[] = [];

function mount(
  storage: StorageAdapter = new MemoryStorageAdapter()
): EditorConsole {
  const mounted = mountConsole({ storage });
  kMounted.push(mounted);

  return mounted;
}

function scopes(
  attributes: Record<string, string> = {}
): HTMLElement[] {
  return [0, 1].map(() => {
    const scope = document.createElement("jolly-scope");
    for (const [name, value] of Object.entries(attributes)) {
      scope.setAttribute(name, value);
    }
    document.body.append(scope);

    return scope;
  });
}

function consoleElement(): HTMLElementTagNameMap["jolly-console"] | null {
  return document.querySelector("jolly-console");
}

describe("mountConsole", () => {
  afterEach(() => {
    for (const mounted of kMounted.splice(0)) {
      mounted.dispose();
    }
    document.body.replaceChildren();
  });

  test("mounts the console element on the first request to open it", async() => {
    const shortcut = new KeyboardEvent("keydown", {
      key: "k",
      ctrlKey: true,
      cancelable: true
    });
    const requests: Record<string, (page: EditorConsole) => void> = {
      open: ({ commands }) => commands.open(),
      toggle: (page) => page.toggle(),
      shortcut: () => window.dispatchEvent(shortcut)
    };

    for (const [name, request] of Object.entries(requests)) {
      const page = mount();
      const opened = Promise.withResolvers<void>();
      page.commands.on("opened", opened.resolve);
      assert.equal(consoleElement(), null, name);

      request(page);
      await opened.promise;
      assert.equal(consoleElement()?.console, page.commands, name);
      assert.equal(consoleElement()?.open, true, name);

      page.toggle();
      assert.equal(consoleElement()?.open, false, name);
      page.dispose();
      assert.equal(consoleElement(), null, name);
    }
    assert.equal(shortcut.defaultPrevented, true);
  });

  test("shows the script editor of a script requested before mounting", async() => {
    const { commands } = mount();
    const opened = Promise.withResolvers<void>();
    commands.on("opened", opened.resolve);

    commands.editScript();
    await opened.promise;
    const element = consoleElement();
    await element?.updateComplete;

    assert.ok(element?.shadowRoot?.querySelector("jolly-console-script"));
  });

  test("mounts nothing when disposed while the element loads", async() => {
    const page = mount();
    page.commands.open();
    page.dispose();

    await import("@jolly-pixel/console/element");
    await setImmediate();

    assert.equal(consoleElement(), null);
  });

  test("theme and density read and write the appearance of every scope", async() => {
    const { commands } = mount();
    for (const [name, value] of [["theme", "dark"], ["density", "compact"]]) {
      assert.equal(await submit(commands, `${name} ${value}`), "error: This page has no jolly-scope");
    }

    const page = scopes();
    for (const [line, printed, attribute, value] of [
      ["theme", "auto", "theme", null],
      ["theme Light", "light", "theme", "light"],
      ["theme auto", "auto", "theme", null],
      ["density", "default", "density", null],
      ["density Compact", "compact", "density", "compact"],
      ["density default", "default", "density", "default"]
    ] as const) {
      assert.equal(await submit(commands, line), `info: ${printed}`, line);
      assert.deepEqual(page.map((scope) => scope.getAttribute(attribute)), [value, value], line);
    }
  });

  test("the next console on a storage restores what was written, skipping an invalid value", async() => {
    const storage = new MemoryStorageAdapter();
    const { commands } = mount(storage);
    await commands.submit("theme dark");
    assert.equal(storage.get("jolly-pixel:theme"), null);
    scopes();
    await commands.submit("theme light");
    await commands.submit("density compact");

    for (const [theme, expected] of [["light", "light"], ["neon", "dark"]]) {
      storage.set("jolly-pixel:theme", theme);
      document.body.replaceChildren();
      const [scope] = scopes({ theme: "dark", density: "comfortable" });
      mount(storage);

      assert.equal(scope.getAttribute("theme"), expected);
      assert.equal(scope.getAttribute("density"), "compact");
    }
  });
});
