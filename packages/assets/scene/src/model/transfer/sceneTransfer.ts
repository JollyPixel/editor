// Import Third-party Dependencies
import { InvalidEntryError } from "@jolly-pixel/asset.common";
import * as z from "zod/mini";

// Import Internal Dependencies
import {
  sceneComponentSchema,
  sceneNodeSchema,
  sceneTemplateReferenceSchema
} from "../SceneCommand.schema.ts";
import {
  COMPONENT_TRANSFER_KIND,
  CopiedComponent
} from "./CopiedComponent.ts";
import {
  CopiedNodes,
  NODES_TRANSFER_KIND
} from "./CopiedNodes.ts";

// CONSTANTS
const kTransferSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal(NODES_TRANSFER_KIND),
    nodes: z.array(sceneNodeSchema).check(z.minLength(1))
  }),
  z.object({
    kind: z.literal(COMPONENT_TRANSFER_KIND),
    owner: z.object({
      id: z.string().check(z.minLength(1)),
      template: z.optional(sceneTemplateReferenceSchema)
    }),
    component: sceneComponentSchema
  })
]);

export type SceneTransfer = CopiedNodes | CopiedComponent;

export function decodeSceneTransfer(
  text: string
): SceneTransfer | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  }
  catch {
    return null;
  }

  const result = kTransferSchema.safeParse(parsed);
  if (!result.success) {
    return null;
  }

  const { data } = result;
  if (data.kind === COMPONENT_TRANSFER_KIND) {
    return new CopiedComponent(data.component, data.owner);
  }

  try {
    return new CopiedNodes(data.nodes);
  }
  catch (error) {
    if (error instanceof InvalidEntryError) {
      return null;
    }

    throw error;
  }
}
