// Import Third-party Dependencies
import * as z from "zod/mini";

// Import Internal Dependencies
import type { Actor } from "../EventStore.ts";

// CONSTANTS
const kActorSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("user"),
    id: z.string()
  }),
  z.object({
    type: z.literal("system"),
    source: z.string()
  })
]);

export function parseActor(
  json: string
): Actor {
  return kActorSchema.parse(JSON.parse(json));
}
