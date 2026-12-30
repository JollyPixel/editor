// Import Third-party Dependencies
import {
  expect,
  test
} from "tstyche";

// Import Internal Dependencies
import {
  Actor,
  SceneProperty
} from "../../../../src/index.ts";

test("only a Vector3 property takes a point gizmo", () => {
  expect(SceneProperty).type.toBeCallableWith({ type: "Vector3", gizmo: "point" });
  expect(SceneProperty).type.toBeCallableWith({ type: "Vector3" });
  expect(SceneProperty).type.not.toBeCallableWith({ type: "number", gizmo: "point" });
  expect(SceneProperty).type.not.toBeCallableWith({ type: "Actor", gizmo: "point" });
  expect(SceneProperty).type.not.toBeCallableWith({ type: () => Actor, gizmo: "point" });
});
