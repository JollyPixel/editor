// Import Third-party Dependencies
import {
  MessageProtocol,
  withCommandHeader
} from "@jolly-pixel/network";
import * as z from "zod/mini";

// Import Internal Dependencies
import { sceneCommandSchema } from "../model/SceneCommand.schema.ts";

export const sceneCommandProtocol: MessageProtocol = new MessageProtocol(
  z.union(sceneCommandSchema.def.options.map(withCommandHeader))
);
