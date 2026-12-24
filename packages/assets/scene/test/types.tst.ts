// Import Third-party Dependencies
import {
  expect,
  test
} from "tstyche";
import type { Systems } from "@jolly-pixel/ecs";

// Import Internal Dependencies
import type {
  SceneActorJSON,
  SceneCommand,
  SceneGameFile,
  SceneTreeReader
} from "../src/index.ts";

test("SceneGameFile and the scene file of the engine describe the same files", () => {
  expect<SceneGameFile>().type.toBeAssignableTo<Systems.SceneFile>();
  expect<Systems.SceneFile>().type.toBeAssignableTo<SceneGameFile>();
});

test("a component of the engine fits a command without a schema of its data", () => {
  expect<Systems.SceneComponentFile>().type.toBeAssignableTo<
    Extract<SceneCommand, { action: "component-added"; }>["component"]
  >();
});

test("SceneTreeReader hands out actors that cannot stand in for an owned copy", () => {
  expect<ReturnType<SceneTreeReader["actor"]>>().type.not.toBeAssignableTo<
    SceneActorJSON | undefined
  >();
});
