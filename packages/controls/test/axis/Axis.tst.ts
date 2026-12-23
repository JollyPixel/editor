// Import Third-party Dependencies
import {
  expect,
  test
} from "tstyche";

// Import Internal Dependencies
import {
  Axis,
  AxisMap,
  InputCombination
} from "../../src/index.ts";

declare const target: { x: number; y: number; z: number; };

test("halves accept keys, sentinels, keyboard actions and conditions", () => {
  expect(Axis.buttons).type.toBeCallableWith("D", "KeyS.down");
  expect(Axis.buttons).type.toBeCallableWith("ANY");
  expect(Axis.buttons).type.toBeCallableWith(InputCombination.mouse("left.down"), null);
  expect(Axis.buttons).type.not.toBeCallableWith("d");
  expect(Axis.buttons).type.not.toBeCallableWith("KeyW.held");
  expect(Axis.buttons).type.not.toBeCallableWith("left.down");
});

test("gamepadStick() takes a pad index and a stick axis, and cannot nest as a source", () => {
  expect(Axis.gamepadStick(3, 1)).type.toBe<Axis>();
  expect(Axis.gamepadStick).type.not.toBeCallableWith(4, "LeftStickX");
  expect(Axis.gamepadStick).type.not.toBeCallableWith(0, "A");
  expect(Axis.buttons("KeyW").or).type.not.toBeCallableWith(Axis.gamepadStick(0, "LeftStickY"));
});

test("AxisMap infers its names, and an explicit string map accepts any", () => {
  const map = new AxisMap({ moveX: Axis.buttons("KeyD"), moveY: Axis.buttons("KeyW") });

  expect(map).type.toBe<AxisMap<"moveX" | "moveY">>();
  expect(map.names).type.toBe<Iterable<"moveX" | "moveY">>();
  expect(map.value).type.not.toBeCallableWith("jump");
  expect(map.vector2("moveX", "moveY", target)).type.toBe<typeof target>();
  expect(map.vector3("moveX", "moveY", "moveX", target)).type.toBe<typeof target>();
  expect(map.vector2).type.not.toBeCallableWith("moveX", "jump", target);
  expect(map.vector2).type.not.toBeCallableWith("moveX", "moveY", { x: 0 });
  expect(AxisMap).type.not.toBeConstructableWith({ moveX: "KeyD" });
  expect(new AxisMap<string>({}).value).type.toBeCallableWith("anything");
});
