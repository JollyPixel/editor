// Import Node.js Dependencies
import {
  describe,
  test,
  type TestContext
} from "node:test";
import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";

// Import Third-party Dependencies
import { CommandConsole } from "@jolly-pixel/console";
import {
  MemoryStorageAdapter,
  type NotificationInit
} from "@jolly-pixel/ui";

// Import Internal Dependencies
import { mountLantern } from "#src/ui/lantern/mountLantern.ts";
import { silentLogger } from "../../helpers/logs.ts";
import { stubProperty } from "../../helpers/stub.ts";
import { tour } from "../../helpers/ui/lantern.ts";

function mount(
  context: TestContext
) {
  const commands = new CommandConsole();
  const notices: NotificationInit[] = [];
  const page = mountLantern({
    commands,
    notifications: {
      notify: (init) => {
        notices.push(init);

        return {
          id: String(notices.length),
          update: () => undefined,
          dismiss: () => undefined
        };
      }
    },
    logger: silentLogger(),
    storage: new MemoryStorageAdapter()
  });
  context.after(() => {
    page.dispose();
    document.body.replaceChildren();
  });

  return {
    page,
    commands,
    notices
  };
}

describe("mountLantern", () => {
  test("appends its overlay once a tour starts, unless disposed while it loads", async(t) => {
    t.after(stubProperty(HTMLElement.prototype, "showPopover", () => undefined));
    for (const name of ["requestAnimationFrame", "cancelAnimationFrame"]) {
      t.after(stubProperty(globalThis, name, () => 0));
    }
    for (const disposed of [true, false]) {
      const { page, commands } = mount(t);
      await import("@jolly-pixel/lantern/element");
      assert.equal(document.querySelector("jolly-lantern"), null);

      page.lantern.start(tour("basics"));
      if (disposed) {
        page.dispose();
      }
      await setImmediate();

      assert.equal(document.querySelector("jolly-lantern") === null, disposed);
      const [entry] = await commands.submit("/tour.list");
      assert.equal(entry.kind === "error", disposed);
      assert.equal(page.lantern.current === null, disposed);
    }
  });

  test("notifies each tour offered while offers are muted, once", (t) => {
    const { page: { lantern }, notices } = mount(t);
    const basics = tour("basics");
    lantern.register(basics);
    lantern.seen.mute();

    lantern.offer(basics);
    lantern.offer(basics);

    assert.deepEqual(notices.map((notice) => notice.title), ["Tour available: Tour basics"]);
  });
});
