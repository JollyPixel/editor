// Import Node.js Dependencies
import {
  afterEach,
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";

// Import Internal Dependencies
import {
  PageAppearance,
  type Appearance
} from "#src/preferences/appearance/PageAppearance.ts";

function scope(
  attributes: Record<string, string> = {},
  root: HTMLElement = document.body
): HTMLElement {
  const element = document.createElement("jolly-scope");
  for (const [name, value] of Object.entries(attributes)) {
    element.setAttribute(name, value);
  }
  root.append(element);

  return element;
}

describe("PageAppearance", () => {
  afterEach(() => document.body.replaceChildren());

  test("reads the first scope and applies to all of them, on a page that has any", () => {
    const appearance = new PageAppearance();
    appearance.apply({
      theme: "light",
      density: "compact"
    });
    assert.deepEqual(appearance.toJSON(), {
      theme: "auto",
      density: "default"
    });

    const scopes = [
      scope({ theme: "light", density: "compact" }),
      scope({ theme: "dark" })
    ];
    assert.deepEqual(appearance.toJSON(), {
      theme: "light",
      density: "compact"
    });

    appearance.apply({
      theme: "auto",
      density: "comfortable"
    });
    for (const element of scopes) {
      assert.equal(element.hasAttribute("theme"), false);
      assert.equal(element.getAttribute("density"), "comfortable");
    }
  });

  test("reads and writes only the scopes of the root it was given", () => {
    const root = document.createElement("div");
    const inner = scope({}, root);
    const outer = scope({ theme: "light" });

    new PageAppearance(root).theme = "dark";

    assert.equal(inner.getAttribute("theme"), "dark");
    assert.equal(outer.getAttribute("theme"), "light");
  });

  test("watch reports appearance changes of any scope until aborted", async() => {
    const [first, second] = [scope({ theme: "dark" }), scope()];
    const bystander = document.body.appendChild(document.createElement("div"));
    const received: Appearance[] = [];
    const listening = new AbortController();
    new PageAppearance().watch((appearance) => received.push(appearance), listening.signal);
    new PageAppearance().watch(() => assert.fail(), AbortSignal.abort());

    for (const [element, name, value, reports] of [
      [first, "theme", "light", 1],
      [first, "title", "ignored", 1],
      [bystander, "theme", "ignored", 1],
      [second, "density", "compact", 2]
    ] as const) {
      element.setAttribute(name, value);
      await setImmediate();
      assert.equal(received.length, reports, name);
    }
    listening.abort();
    first.setAttribute("theme", "dark");
    await setImmediate();

    assert.deepEqual(received, [
      { theme: "light", density: "default" },
      { theme: "light", density: "default" }
    ]);
  });
});
