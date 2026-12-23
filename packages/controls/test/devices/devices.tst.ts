// Import Third-party Dependencies
import {
  expect,
  test
} from "tstyche";

// Import Internal Dependencies
import type {
  Gamepad,
  Input,
  InputDevicePreference,
  InputListenerType,
  Mouse,
  MouseButtonState,
  MouseLockState
} from "../../src/index.ts";

declare const input: Input;
declare const gamepad: Gamepad;
declare const mouse: Mouse;
declare const target: { x: number; y: number; z: number; };

test("Input events are typed, and listener types are dot paths over devices", () => {
  input.on("devicePreferenceChange", (preference) => {
    expect(preference).type.toBe<InputDevicePreference>();
  });
  expect(input.on).type.toBeCallableWith("exit", () => void 0);
  expect(input.on).type.not.toBeCallableWith("keyboard.down", () => void 0);

  expect<"mouse.down" | "keyboard.KeyA">().type.toBeAssignableTo<InputListenerType>();
  expect<"keyboard.A">().type.not.toBeAssignableTo<InputListenerType>();
  expect<"mouse.click">().type.not.toBeAssignableTo<InputListenerType>();
});

test("Gamepad queries take a pad index and a control name or index", () => {
  expect(gamepad.isButtonDown).type.toBeCallableWith(0, "A");
  expect(gamepad.wasButtonJustPressed).type.toBeCallableWith(3, 12);
  expect(gamepad.isButtonDown).type.not.toBeCallableWith(4, "A");
  expect(gamepad.isButtonDown).type.not.toBeCallableWith(0, "Jump");
  expect(gamepad.isButtonDown).type.not.toBeCallableWith(0, "LeftStickX");
  expect(gamepad.axisValue).type.toBeCallableWith(0, "LeftStickX");
  expect(gamepad.axisValue).type.not.toBeCallableWith(0, "A");
  expect(gamepad.wasAxisJustPressed).type.toBeCallableWith(0, 1, { autoRepeat: true, positive: true });
  expect(gamepad.wasAxisJustReleased).type.not.toBeCallableWith(0, 1, { autoRepeat: true });
  gamepad.on("connect", (pad) => {
    expect(pad).type.toBe<globalThis.Gamepad>();
  });
});

test("Mouse queries take names, indexes and sentinels, except buttonState()", () => {
  expect(mouse.isDown).type.toBeCallableWith("left");
  expect(mouse.wasJustPressed).type.toBeCallableWith(3);
  expect(mouse.wasJustReleased).type.toBeCallableWith("ANY");
  expect(mouse.isDown).type.not.toBeCallableWith("KeyA");
  expect(mouse.buttonState("right")).type.toBe<Readonly<MouseButtonState>>();
  expect(mouse.buttonState).type.not.toBeCallableWith("ANY");
});

test("Mouse vector writers return the target type, and events are typed", () => {
  expect(mouse.positionTo(target)).type.toBe<typeof target>();
  expect(mouse.deltaTo(target)).type.toBe<typeof target>();
  expect(mouse.scrollTo(target)).type.toBe<typeof target>();
  expect(mouse.positionTo).type.not.toBeCallableWith({ x: 0 });
  mouse.on("lockStateChange", (state) => {
    expect(state).type.toBe<MouseLockState>();
  });
  expect(mouse.on).type.not.toBeCallableWith("click", () => void 0);
});
