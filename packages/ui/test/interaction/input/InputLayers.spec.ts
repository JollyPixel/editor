// Import Node.js Dependencies
import assert from "node:assert/strict";
import {
  afterEach,
  beforeEach,
  describe,
  test
} from "node:test";

// Import Internal Dependencies
import { InputLayers } from "../../../src/interaction/input/InputLayers.ts";

function press(
  target: EventTarget,
  type = "keydown"
): KeyboardEvent {
  const event = new KeyboardEvent(type, {
    key: "Escape",
    bubbles: true,
    composed: true,
    cancelable: true
  });
  target.dispatchEvent(event);

  return event;
}

describe("InputLayers", () => {
  let layers: InputLayers;
  let button: HTMLElement;

  function pushDismissible(
    onDismiss: () => void = () => undefined
  ): () => void {
    const release = layers.push({
      dismiss: () => {
        release();
        onDismiss();

        return true;
      }
    });

    return release;
  }

  beforeEach(() => {
    layers = new InputLayers();
    button = document.createElement("button");
    document.body.append(button);
  });

  afterEach(() => {
    button.remove();
  });

  test("blocks keydown and keypress while any layer is open, never keyup", () => {
    assert.equal(layers.open, false);
    assert.equal(layers.blocks(press(button)), false);

    const releaseDialog = layers.push();
    const releasePopover = layers.push();
    assert.equal(layers.open, true);
    assert.equal(layers.blocks(press(button)), true);
    assert.equal(layers.blocks(press(button, "keypress")), true);
    assert.equal(layers.blocks(press(button, "keyup")), false);

    releasePopover();
    assert.equal(layers.blocks(press(button)), true);

    releaseDialog();
    assert.equal(layers.open, false);
    assert.equal(layers.blocks(press(button)), false);
  });

  test("keeps an event blocked when a listener closes the layer during its dispatch", () => {
    const release = layers.push();
    let seenByLaterListener = false;
    function observe(
      dispatched: Event
    ): void {
      seenByLaterListener = layers.blocks(dispatched);
    }
    document.addEventListener("keydown", release, true);
    document.addEventListener("keydown", observe);
    const event = press(button);
    document.removeEventListener("keydown", release, true);
    document.removeEventListener("keydown", observe);

    assert.equal(layers.open, false);
    assert.equal(seenByLaterListener, true);
    assert.equal(layers.blocks(event), true);
  });

  test("release is idempotent and cannot close another layer", () => {
    const releaseFirst = layers.push();
    const releaseSecond = layers.push();
    releaseFirst();
    releaseFirst();
    assert.equal(layers.open, true);

    releaseSecond();
    assert.equal(layers.open, false);
  });

  test("notifies engage listeners only when the first layer opens", () => {
    let engaged = 0;
    const unsubscribe = layers.onEngage(() => {
      engaged++;
    });
    const releaseFirst = layers.push();
    layers.push()();
    releaseFirst();
    layers.push()();
    assert.equal(engaged, 2);

    unsubscribe();
    layers.push()();
    assert.equal(engaged, 2);
  });

  test("listens on the configured target", () => {
    const host = document.createElement("div");
    const child = document.createElement("span");
    host.append(child);
    const scoped = new InputLayers({
      target: () => host
    });
    const release = scoped.push();

    assert.equal(scoped.blocks(press(child)), true);
    assert.equal(scoped.blocks(press(button)), false);
    release();
  });

  test("dismissAll closes every dismissible layer, newest first", () => {
    const order: string[] = [];
    assert.equal(layers.dismissAll(), true);

    pushDismissible(() => order.push("dialog"));
    pushDismissible(() => order.push("popover"));

    assert.equal(layers.dismissAll(), true);
    assert.deepEqual(order, ["popover", "dialog"]);
    assert.equal(layers.open, false);
  });

  test("dismissAll reports a layer that refuses or cannot be dismissed, and closes the others", () => {
    for (const options of [{ dismiss: () => false }, undefined]) {
      const dismissed: string[] = [];
      pushDismissible(() => dismissed.push("first"));
      const releaseLocked = layers.push(options);
      pushDismissible(() => dismissed.push("last"));

      assert.equal(layers.dismissAll(), false);
      assert.deepEqual(dismissed, ["last", "first"]);
      assert.equal(layers.open, true);

      releaseLocked();
      assert.equal(layers.open, false);
    }
  });

  test("dismissAll skips a layer released by an earlier dismiss", () => {
    let innerDismissed = false;
    const releaseInner = pushDismissible(() => {
      innerDismissed = true;
    });
    pushDismissible(releaseInner);

    assert.equal(layers.dismissAll(), true);
    assert.equal(innerDismissed, false);
  });
});
