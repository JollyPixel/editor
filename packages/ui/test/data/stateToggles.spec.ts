// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { render } from "lit";

// Import Internal Dependencies
import type { TreeLock } from "../../src/data/tree/contract.ts";
import { renderLock } from "../../src/data/tree/stateToggles.ts";

function renderedLock(
  locked: TreeLock | undefined
) {
  const container = document.createElement("div");
  let toggles = 0;
  render(renderLock(locked, () => {
    toggles++;
  }), container);

  return {
    lock: container.querySelector<HTMLElement>(".lock-toggle"),
    get toggles() {
      return toggles;
    }
  };
}

describe("Data.renderLock", () => {
  test("renders no lock for a row without a lock state", () => {
    assert.equal(renderedLock(undefined).lock, null);
  });

  test("renders a pressed toggle for a row that holds the lock", () => {
    const rendered = renderedLock(true);
    rendered.lock?.click();

    assert.deepEqual(
      [
        rendered.lock?.tagName,
        rendered.lock?.getAttribute("aria-pressed"),
        rendered.lock?.getAttribute("aria-label"),
        rendered.toggles
      ],
      ["BUTTON", "true", "Unlock", 1]
    );
  });

  test("renders an unpressed toggle for an unlocked row", () => {
    const rendered = renderedLock(false);
    rendered.lock?.click();

    assert.deepEqual(
      [
        rendered.lock?.getAttribute("data-active"),
        rendered.lock?.getAttribute("aria-label"),
        rendered.toggles
      ],
      ["false", "Lock", 1]
    );
  });

  test("renders a lock that cannot be toggled for a row locked from above", () => {
    const rendered = renderedLock("inherited");
    rendered.lock?.click();

    assert.deepEqual(
      [
        rendered.lock?.tagName,
        rendered.lock?.getAttribute("data-active"),
        rendered.lock?.getAttribute("aria-label"),
        rendered.toggles
      ],
      ["SPAN", "inherited", "Locked by a row above", 0]
    );
  });
});
