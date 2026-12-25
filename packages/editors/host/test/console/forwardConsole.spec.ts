// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import {
  CommandConsole,
  ConsoleMirror
} from "@jolly-pixel/console";

// Import Internal Dependencies
import { forwardConsole } from "#src/console/forwardConsole.ts";
import { fakeShell } from "../helpers/shell.ts";

function pressCtrlK(
  init: KeyboardEventInit = {}
): boolean {
  return window.dispatchEvent(new KeyboardEvent("keydown", {
    key: "k",
    ctrlKey: true,
    cancelable: true,
    ...init
  }));
}

describe("forwardConsole", () => {
  test("Ctrl+K asks the shell to toggle its console until disposed", () => {
    const { shell, posted } = fakeShell();
    const page = forwardConsole(shell);

    assert.equal(pressCtrlK(), false);
    pressCtrlK({ shiftKey: true });
    page.dispose();
    pressCtrlK();

    assert.deepEqual(posted, [{ type: "jolly-toggle-console" }]);
  });

  test("applies the launch appearance to every scope, then the pushed ones until disposed", (t) => {
    const scopes = [0, 1].map(() => {
      const scope = document.createElement("jolly-scope");
      scope.setAttribute("theme", "dark");
      document.body.append(scope);
      t.after(() => scope.remove());

      return scope;
    });
    function assertAppearance(
      theme: string | null,
      density: string
    ): void {
      for (const scope of scopes) {
        assert.equal(scope.getAttribute("theme"), theme);
        assert.equal(scope.getAttribute("density"), density);
      }
    }
    const { shell, push } = fakeShell({ appearance: { theme: "auto", density: "compact" } });

    const page = forwardConsole(shell);
    assertAppearance(null, "compact");
    push({ type: "jolly-appearance", appearance: { theme: "light", density: "default" } });
    assertAppearance("light", "default");
    page.dispose();
    push({ type: "jolly-appearance", appearance: { theme: "dark", density: "compact" } });
    assertAppearance("light", "default");
  });

  test("serves the editor's namespaces on the launch console port", async(t) => {
    const { port1, port2 } = new MessageChannel();
    const page = forwardConsole(fakeShell({ ports: { console: port1 } }).shell);
    const shellConsole = new CommandConsole();
    const mirror = new ConsoleMirror(port2, shellConsole);
    t.after(() => {
      mirror.close();
      page.dispose();
    });

    mirror.active = true;
    page.commands.registerNamespace("brush").registerVariable("size", {
      type: "number",
      description: "Brush size",
      get: () => 3,
      set: () => undefined
    });

    await t.waitFor(() => assert.equal(
      shellConsole.registry.resolveVariable("brush.size")?.def.get(),
      3
    ), { interval: 1 });
  });
});
