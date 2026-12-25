// Import Third-party Dependencies
import {
  expect,
  test
} from "tstyche";
import type { Infer } from "@jolly-pixel/network";

// Import Internal Dependencies
import type {
  environmentCommandSchema,
  environmentFileSchema
} from "../src/network/EnvironmentCommand.schema.ts";
import type {
  EnvironmentCommand,
  EnvironmentFile
} from "../src/network/types.ts";

test("the schemas validate the engine's file and the document's command, and nothing else", () => {
  expect<Infer<typeof environmentFileSchema>>().type.toBeAssignableTo<EnvironmentFile>();
  expect<EnvironmentFile>().type.toBeAssignableTo<Infer<typeof environmentFileSchema>>();
  expect<Infer<typeof environmentCommandSchema>>().type.toBeAssignableTo<EnvironmentCommand>();
  expect<EnvironmentCommand>().type.toBeAssignableTo<Infer<typeof environmentCommandSchema>>();
});
