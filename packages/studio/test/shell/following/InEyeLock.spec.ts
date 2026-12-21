// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { InEyeLock } from "../../../src/shell/following/InEyeLock.ts";

interface LockHarness extends Disposable {
  page: HTMLElement;
  spared: HTMLElement;
  log: string[];
  lock(locked: boolean): void;
}

function lockHarness(): LockHarness {
  const page = document.createElement("button");
  const spared = document.createElement("button");
  document.body.append(page, spared);
  const log: string[] = [];
  let locked = true;
  const lock = new InEyeLock({
    locked: () => locked,
    spared: () => [spared, null],
    onEscape: () => log.push("escape"),
    onRefusedInput: () => log.push("refused")
  });
  lock.hostConnected();
  for (const element of [page, spared]) {
    for (const type of ["pointerdown", "click", "keydown", "wheel"]) {
      element.addEventListener(type, () => log.push(`${element === page ? "page" : "spared"} ${type}`));
    }
  }

  return {
    page,
    spared,
    log,
    lock: (value) => {
      locked = value;
    },
    [Symbol.dispose]: () => {
      lock.hostDisconnected();
      page.remove();
      spared.remove();
    }
  };
}

function send(
  target: HTMLElement,
  type: string,
  init: KeyboardEventInit = {}
): boolean {
  const event = type === "keydown" ?
    new KeyboardEvent(type, { bubbles: true, cancelable: true, composed: true, ...init }) :
    new Event(type, { bubbles: true, cancelable: true, composed: true });

  return target.dispatchEvent(event);
}

describe("InEyeLock", () => {
  test("refuses presses, clicks and keys on the page, and lets it scroll", () => {
    using harness = lockHarness();
    const { page, log } = harness;

    const pressed = send(page, "pointerdown");
    send(page, "click");
    send(page, "keydown", { key: "Enter" });
    const scrolled = send(page, "wheel");

    assert.equal(pressed, false);
    assert.equal(scrolled, true);
    assert.deepEqual(log, ["refused", "page wheel"]);
  });

  test("lets the scroll keys through, unless a control has the focus", () => {
    using harness = lockHarness();
    const { page } = harness;
    const text = document.createElement("div");
    document.body.append(text);

    const scrolled = ["PageDown", "ArrowDown", " ", "End"].map(
      (key) => send(text, "keydown", { key })
    );
    const typed = send(text, "keydown", { key: "a" });
    const onControl = send(page, "keydown", { key: "ArrowDown" });
    text.remove();

    assert.deepEqual(scrolled, [true, true, true, true]);
    assert.equal(typed, false);
    assert.equal(onControl, false);
  });

  test("leaves the spared elements usable, and stops on Escape from anywhere", () => {
    using harness = lockHarness();
    const { spared, log } = harness;

    send(spared, "pointerdown");
    send(spared, "click");
    send(spared, "keydown", { key: "a" });
    send(spared, "keydown", { key: "Escape" });

    assert.deepEqual(log, [
      "spared pointerdown",
      "spared click",
      "spared keydown",
      "escape"
    ]);
  });

  test("refuses nothing while unlocked", () => {
    using harness = lockHarness();
    const { page, log } = harness;
    harness.lock(false);

    send(page, "click");
    send(page, "keydown", { key: "Escape" });

    assert.deepEqual(log, ["page click", "page keydown"]);
  });
});
