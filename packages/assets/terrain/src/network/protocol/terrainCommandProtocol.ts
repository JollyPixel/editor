// Import Third-party Dependencies
import {
  MessageProtocol,
  withCommandHeader
} from "@jolly-pixel/network";
import * as z from "zod/mini";

// Import Internal Dependencies
import { terrainCommandSchema } from "../../model/TerrainCommand.schema.ts";

export const terrainCommandProtocol: MessageProtocol = new MessageProtocol(
  z.union(terrainCommandSchema.def.options.map(withCommandHeader))
);
