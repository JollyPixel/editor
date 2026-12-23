// Import Third-party Dependencies
import {
  expect,
  test
} from "tstyche";

// Import Internal Dependencies
import {
  AliasedKeyInput,
  AtomicInput,
  bindInputCondition,
  InputCombination,
  type AllInputs,
  type AtLeastOneInput,
  type BoundInputCondition,
  type CombinedInputAction,
  type CombinedInputType,
  type HoldInput,
  type Input,
  type InputDevices,
  type KeyCode,
  type NoneInputs,
  type SequenceInputs
} from "../../src/index.ts";

declare const text: string;
declare const type: CombinedInputType;
declare const input: Input;
declare const devices: InputDevices;

const key = InputCombination.key("KeyA");

test("key() accepts keys, shorthands, sentinels and combined actions", () => {
  expect(key).type.toBe<AtomicInput>();
  expect(InputCombination.key).type.toBeCallableWith("KeyA", "down");
  expect(InputCombination.key).type.toBeCallableWith("A.down");
  expect(InputCombination.key).type.toBeCallableWith("7.pressed");
  expect(InputCombination.key).type.toBeCallableWith("ANY", "released");
  expect(InputCombination.key).type.not.toBeCallableWith("a.down");
  expect(InputCombination.key).type.not.toBeCallableWith("left.down");
  expect(InputCombination.key).type.not.toBeCallableWith("KeyA.down", "pressed");
  expect(InputCombination.key).type.not.toBeCallableWith("KeyA", "held");
  expect(InputCombination.key).type.not.toBeCallableWith("KeyA.held");
  expect(InputCombination.key).type.not.toBeCallableWith("ANY.down");
  expect(InputCombination.key).type.not.toBeCallableWith(text);
});

test("mouse() and gamepad() only accept their own controls", () => {
  expect(InputCombination.mouse("left")).type.toBe<AtomicInput>();
  expect(InputCombination.mouse).type.toBeCallableWith("scrollUp.pressed");
  expect(InputCombination.mouse).type.toBeCallableWith("ANY", "down");
  expect(InputCombination.mouse).type.not.toBeCallableWith("left.down", "pressed");
  expect(InputCombination.mouse).type.not.toBeCallableWith("KeyA");
  expect(InputCombination.mouse).type.not.toBeCallableWith("ANY.down");
  expect(InputCombination.gamepad(0, "A")).type.toBe<AtomicInput>();
  expect(InputCombination.gamepad).type.toBeCallableWith(3, 12, "down");
  expect(InputCombination.gamepad).type.not.toBeCallableWith(4, "A");
  expect(InputCombination.gamepad).type.not.toBeCallableWith(0, "Jump");
});

test("AtomicInput pairs each input type with its own action", () => {
  expect(AtomicInput).type.toBeConstructableWith("key", "ANY", "down");
  expect(AtomicInput).type.toBeConstructableWith("mouse", "left", "released");
  expect(AtomicInput).type.toBeConstructableWith("gamepad", [3, 12], "down");
  expect(AtomicInput).type.not.toBeConstructableWith("key", "left");
  expect(AtomicInput).type.not.toBeConstructableWith("mouse", "KeyA");
  expect(AtomicInput).type.not.toBeConstructableWith("gamepad", "KeyA");
  expect(AtomicInput).type.not.toBeConstructableWith("key", "KeyA", "held");
  expect(AtomicInput).type.not.toBeConstructableWith(type, "KeyA");
});

test("isCombinedAction() narrows in both branches", () => {
  const action = "KeyA" as "KeyA" | "KeyA.down" | "left.pressed";
  if (InputCombination.isCombinedAction(action)) {
    expect(action).type.toBe<"KeyA.down" | "left.pressed">();
  }
  else {
    expect(action).type.toBe<"KeyA">();
  }

  const value: unknown = "KeyA.down";
  if (InputCombination.isCombinedAction(value)) {
    expect(value).type.toBe<CombinedInputAction>();
  }
});

test("composite helpers return their own class and only take keyboard strings", () => {
  expect(InputCombination.all(key, "KeyB.down")).type.toBe<AllInputs>();
  expect(InputCombination.atLeastOne(key, "KeyB.down")).type.toBe<AtLeastOneInput>();
  expect(InputCombination.none(key, "KeyB.down")).type.toBe<NoneInputs>();
  expect(InputCombination.sequence(key, "KeyB.down")).type.toBe<SequenceInputs>();
  expect(InputCombination.sequenceWithTimeout(250, key)).type.toBe<SequenceInputs>();
  expect(InputCombination.all).type.not.toBeCallableWith("left.down");
  expect(InputCombination.all).type.not.toBeCallableWith("KeyA");
  expect(InputCombination.sequenceWithTimeout).type.not.toBeCallableWith("KeyA.down");
});

test("hold() accepts a key or an entry and sustain pair", () => {
  expect(InputCombination.hold("ControlLeft")).type.toBe<HoldInput>();
  expect(InputCombination.hold).type.toBeCallableWith(key, key);
  expect(InputCombination.hold).type.not.toBeCallableWith("left");
  expect(InputCombination.hold).type.not.toBeCallableWith("ControlLeft.pressed");
  expect(InputCombination.hold).type.not.toBeCallableWith(key);
});

test("presets are read-only aliased keys", () => {
  expect(InputCombination.Mod.pressed).type.toBe<AliasedKeyInput>();
  expect(InputCombination.MoveUp.keys).type.toBe<KeyCode[]>();
  expect(AliasedKeyInput).type.toBeConstructableWith(["W", "ArrowUp"], "pressed");
  expect(AliasedKeyInput).type.toBeConstructableWith(() => ["MetaLeft"]);
  expect(AliasedKeyInput).type.not.toBeConstructableWith(["left"]);
  expect(AliasedKeyInput).type.not.toBeConstructableWith(["ANY"]);
  expect(AliasedKeyInput).type.not.toBeConstructableWith(["KeyA"], "held");

  // @ts-expect-error Cannot assign to 'Control' because it is a read-only property
  InputCombination.Control = InputCombination.Shift;
});

test("bindInputCondition() binds any condition to the devices alone", () => {
  const bound = bindInputCondition({ evaluate: () => true, reset: () => undefined }, devices);

  expect(bound).type.toBe<BoundInputCondition>();
  expect(bound()).type.toBe<boolean>();
  expect(bound).type.not.toBeCallableWith(input);
  expect(key.evaluate).type.toBeCallableWith(input);
  expect(bindInputCondition).type.not.toBeCallableWith(key);
  expect(bindInputCondition).type.not.toBeCallableWith(key, {});
});
