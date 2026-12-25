// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  color,
  ColorSession
} from "./fixtures/colorSession.ts";

// CONSTANTS
const kForeground = color("#111111");
const kBackground = color("#eeeeee", 0.5);

describe("UI.ColorController", () => {
  test("reads the brush of the active canvas, or defaults without one", () => {
    const session = new ColorSession();
    session.canvas.brush.primary.set("#abcdef", 0.25);
    assert.deepEqual(session.colors, [color("#abcdef", 0.25), kBackground]);

    session.active = null;
    assert.deepEqual(session.colors, [color("#000000"), color("#ffffff")]);
  });

  test("undocked, each change writes its own slot and swap exchanges them", () => {
    const session = new ColorSession();
    const { controller, canvas } = session;

    controller.adopt();
    assert.deepEqual(session.colors, [kForeground, kBackground]);

    controller.changeForeground(color("#ff6600"));
    assert.deepEqual(session.colors, [color("#ff6600"), kBackground]);

    controller.pickSecondary("#00ff00");
    assert.deepEqual(session.colors, [color("#ff6600"), color("#00ff00")]);

    controller.swap();
    assert.deepEqual(session.colors, [color("#00ff00"), color("#ff6600")]);

    canvas.brush.secondary.set("#222222");
    controller.onColorPicked({ ...color("#3355ff"), slot: "secondary" });
    assert.deepEqual(session.colors, [color("#00ff00"), color("#3355ff")]);
    controller.onColorPicked(color("#123456"));
    assert.deepEqual(session.colors, [color("#123456"), color("#3355ff")]);
  });

  test("docked, every change writes both slots and undocking restores the background", () => {
    const session = new ColorSession();
    const { controller, host } = session;

    controller.docked = false;
    assert.equal(host.updateCount, 0, "same docked state");
    controller.docked = true;
    assert.equal(host.updateCount, 1);
    assert.deepEqual(session.colors, [kForeground, kForeground]);

    controller.swap();
    controller.changeBackground(color("#0000ff"));
    controller.pickSecondary("#0000ff");
    assert.deepEqual(session.colors, [kForeground, kForeground]);

    controller.changeForeground(color("#ff6600", 0.8));
    assert.deepEqual(session.colors, [color("#ff6600", 0.8), color("#ff6600", 0.8)]);

    controller.onColorPicked({ ...color("#3355ff"), slot: "secondary" });
    assert.deepEqual(session.colors, [color("#3355ff"), color("#3355ff")]);

    controller.previewActive(color("#111111"));
    controller.previewActive(color("#222222"));
    controller.cancelDraft();
    assert.deepEqual(session.colors, [color("#3355ff"), color("#3355ff")]);

    controller.docked = false;
    assert.deepEqual(session.colors, [color("#3355ff"), kBackground]);
  });

  test("docking before a canvas exists applies once the canvas is adopted", () => {
    const session = new ColorSession();
    const { controller, active } = session;
    session.active = null;
    controller.docked = true;

    session.active = active;
    controller.adopt();
    assert.deepEqual(session.colors, [kForeground, kForeground]);

    controller.docked = false;
    assert.deepEqual(session.colors, [kForeground, kBackground]);
  });
});
