// Import Third-party Dependencies
import {
  expect,
  test
} from "tstyche";

// Import Internal Dependencies
import {
  KeyBindingMap,
  KeyBindings,
  KeyChord,
  type ExtendedKeyCode,
  type Keyboard,
  type KeyChordLetter,
  type KeyCode
} from "../../../src/index.ts";

declare const keyboard: Keyboard;
declare const text: string;

test("keys are codes with uppercase or digit shorthands", () => {
  expect<"KeyA" | "A" | "7">().type.toBeAssignableTo<ExtendedKeyCode>();
  expect<"a">().type.not.toBeAssignableTo<ExtendedKeyCode>();
  expect<"AB">().type.not.toBeAssignableTo<ExtendedKeyCode>();
  expect<"A">().type.not.toBeAssignableTo<KeyCode>();
});

test("state queries accept keys and sentinels, except wasJustAutoRepeated()", () => {
  expect(keyboard.isDown).type.toBeCallableWith("A");
  expect(keyboard.wasJustPressed).type.toBeCallableWith("ANY");
  expect(keyboard.wasJustReleased).type.toBeCallableWith("NONE");
  expect(keyboard.isDown).type.not.toBeCallableWith("left");
  expect(keyboard.isDown).type.not.toBeCallableWith(text);
  expect(keyboard.wasJustAutoRepeated).type.toBeCallableWith("A");
  expect(keyboard.wasJustAutoRepeated).type.not.toBeCallableWith("ANY");
});

test("key events are named after physical codes only", () => {
  keyboard.on("KeyA", (event) => {
    expect(event).type.toBe<KeyboardEvent>();
  });
  expect(keyboard.on).type.not.toBeCallableWith("A", () => void 0);
});

test("addGuard() accepts a structural guard and returns a disposer", () => {
  expect(keyboard.addGuard({ blocks: () => true })).type.toBe<() => void>();
  expect(keyboard.addGuard).type.not.toBeCallableWith({});
});

test("bind() accepts codes and lowercase letters after ordered modifiers", () => {
  expect(keyboard.bind).type.toBeCallableWith("g", () => undefined);
  expect(keyboard.bind).type.toBeCallableWith(["Mod+KeyY", "Mod+Shift+z"], () => true);
  expect(keyboard.bind).type.not.toBeCallableWith("Mod+Z", () => undefined);
  expect(keyboard.bind).type.not.toBeCallableWith("Mod+zz", () => undefined);
  expect(keyboard.bind).type.not.toBeCallableWith("1", () => undefined);
  expect(keyboard.bind).type.not.toBeCallableWith("Ctrl+KeyZ", () => undefined);
  expect(keyboard.bind).type.not.toBeCallableWith("Shift+Mod+KeyZ", () => undefined);
  expect(keyboard.bind).type.not.toBeCallableWith("KeyG", () => "handled");
});

test("a KeyChord targets either a code or a letter", () => {
  expect(KeyChord).type.toBeConstructableWith({ code: "KeyZ" });
  expect(KeyChord).type.toBeConstructableWith({ key: "z", mod: true });
  expect(KeyChord).type.not.toBeConstructableWith({ code: "KeyZ", key: "z" });
  expect(KeyChord).type.not.toBeConstructableWith({ mod: true });
  expect(KeyChord).type.not.toBeConstructableWith({ key: "Z" });
  expect(KeyChord.parse("z").key).type.toBe<KeyChordLetter | null>();
  expect(KeyChord.parse("z").code).type.toBe<KeyCode | null>();
  expect(KeyChord.parse("z").format).type.toBeCallableWith({ layout: new Map<string, string>() });
});

test("a KeyBindingMap infers its actions from typed defaults", () => {
  const map = new KeyBindingMap({ undo: "Mod+z", redo: ["Mod+y"] });
  const bindings = new KeyBindings();

  expect(map.actions).type.toBe<readonly ("undo" | "redo")[]>();
  expect(map.chordsBoundTo).type.not.toBeCallableWith("paste");
  expect(KeyBindingMap).type.not.toBeConstructableWith({ undo: "mod+z" });
  expect(KeyBindingMap).type.toBeConstructableWith({ undo: "Mod+z" }, { undo: "anything" });
  expect(map.bind).type.toBeCallableWith(bindings, { undo: () => true });
  expect(map.bind).type.not.toBeCallableWith(bindings, { undo: () => true, paste: () => undefined });
});
