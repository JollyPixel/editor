// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  InvalidKeyChordError,
  KeyChord,
  type KeyChordEvent,
  type KeyChordString
} from "../../../../src/index.ts";

describe("Controls.KeyChord parsing", () => {
  test("parse() reads the modifiers, and either a physical code or a printed letter", () => {
    const { code, key, mod, shift, alt } = KeyChord.parse("Mod+Shift+KeyZ");
    assert.deepEqual([code, key, mod, shift, alt], ["KeyZ", null, true, true, false]);

    const letter = KeyChord.parse("Alt+z");
    assert.deepEqual(
      [letter.code, letter.key, letter.mod, letter.shift, letter.alt],
      [null, "z", false, false, true]
    );
  });

  test("from() accepts canonical chords and toString() writes them back", () => {
    for (const value of ["Mod+Shift+Alt+z", "KeyQ", "Backspace", "Shift+Enter", "Digit1"]) {
      assert.equal(KeyChord.from(value).toString(), value);
    }
    assert.equal(new KeyChord({ alt: true, mod: true, key: "z" }).toString(), "Mod+Alt+z");
    assert.equal(new KeyChord({ code: "Space" }).toString(), "Space");
  });

  test("from() and parse() reject unknown keys, modifiers, and orderings", () => {
    for (const value of ["", "mod+z", "Mod+Z", "Mod+", "Ctrl+z", "Shift+Mod+z", "Mod+Mod+z", "NotAKey"]) {
      for (const read of [KeyChord.from, KeyChord.parse]) {
        assert.throws(
          () => read(value as KeyChordString),
          (error) => error instanceof InvalidKeyChordError && error.chord === value
        );
      }
    }
  });
});

describe("Controls.KeyChord matches()", () => {
  const ctrl = { ctrlKey: true };
  const meta = { metaKey: true };
  const shift = { shiftKey: true };
  const cases: Array<[KeyChordString, Partial<KeyChordEvent>, boolean, apple?: boolean]> = [
    ["Shift+KeyR", { code: "KeyR", ...shift }, true],
    ["Shift+KeyR", { code: "KeyR" }, false],
    ["Shift+KeyR", { code: "KeyR", ...shift, altKey: true }, false],
    ["Shift+KeyR", { code: "KeyE", ...shift }, false],
    ["KeyG", { code: "KeyG", ...ctrl }, false],
    ["KeyG", { code: "KeyG", ...meta }, false],
    ["Mod+KeyZ", { code: "KeyZ", ...ctrl }, true],
    ["Mod+KeyZ", { code: "KeyZ", ...meta }, false],
    ["Mod+KeyZ", { code: "KeyZ", ...meta }, true, true],
    ["Mod+KeyZ", { code: "KeyZ", ...ctrl }, false, true],
    ["Mod+z", { code: "KeyW", key: "z", ...ctrl }, true],
    ["Mod+z", { code: "KeyZ", key: "w", ...ctrl }, false],
    ["m", { code: "Semicolon", key: "m" }, true],
    ["Mod+Shift+z", { code: "KeyZ", key: "Z", ...ctrl, ...shift }, true],
    ["Mod+z", { code: "KeyZ", key: "Z", ...ctrl, ...shift }, false],
    ["Mod+z", { code: "KeyZ", key: "Z", ...ctrl }, true],
    ["Mod+z", { code: "KeyZ", key: "я", ...ctrl }, true],
    ["Alt+z", { code: "KeyZ", key: "Ω", altKey: true }, true],
    ["e", { code: "KeyE", key: "Dead" }, true],
    ["a", { code: "Digit1", key: "&" }, false]
  ];

  for (const [chord, init, expected, apple = false] of cases) {
    test(`${chord} is ${expected} for ${JSON.stringify(init)}${apple ? " on Apple" : ""}`, () => {
      const event = {
        ctrlKey: false,
        metaKey: false,
        shiftKey: false,
        altKey: false,
        code: "",
        key: "",
        ...init
      };

      assert.equal(KeyChord.parse(chord).matches(event, { apple }), expected);
    });
  }
});

describe("Controls.KeyChord format()", () => {
  test("writes a platform label", () => {
    const cases = [
      ["Mod+Shift+KeyZ", "Ctrl+Shift+Z", "⇧⌘Z"],
      ["Mod+Shift+z", "Ctrl+Shift+Z", "⇧⌘Z"],
      ["Mod+Alt+Digit1", "Ctrl+Alt+1", "⌥⌘1"],
      ["BracketLeft", "[", "["],
      ["Escape", "Esc", "Esc"],
      ["NumpadEnter", "Enter", "Enter"],
      ["ShiftRight", "Shift", "⇧"],
      ["ControlLeft", "Ctrl", "⌃"],
      ["F2", "F2", "F2"]
    ] as const;

    for (const [chord, other, apple] of cases) {
      const parsed = KeyChord.parse(chord);

      assert.equal(parsed.format({ apple: false }), other);
      assert.equal(parsed.format({ apple: true }), apple);
    }
  });

  test("names a code, but not a letter, by the character the layout prints", () => {
    const cases = [
      ["Mod+KeyQ", "a", "Ctrl+A"],
      ["KeyW", "й", "Й"],
      ["KeyX", "ab", "X"],
      ["KeyC", " ", "C"],
      ["Digit1", "&", "1"],
      ["BracketLeft", "^", "^"],
      ["Escape", "x", "Esc"],
      ["Mod+z", "w", "Ctrl+Z"]
    ] as const;

    for (const [chord, printed, label] of cases) {
      const parsed = KeyChord.parse(chord);
      const layout = new Map([[parsed.code ?? "KeyZ", printed]]);

      assert.equal(parsed.format({ apple: false, layout }), label);
    }
    assert.equal(KeyChord.parse("KeyE").format({ apple: false, layout: new Map() }), "E");
  });
});
