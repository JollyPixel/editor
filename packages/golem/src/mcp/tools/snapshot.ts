// Import Third-party Dependencies
import {
  STUDIO_SNAPSHOT_MAX_SIZE,
  STUDIO_SNAPSHOT_MIN_SIZE,
  STUDIO_SNAPSHOT_VIEWS
} from "@jolly-pixel/server";
import type { McpServer } from "@modelcontextprotocol/server";
import * as z from "zod";

// Import Internal Dependencies
import type { GolemSession } from "../GolemSession.ts";
import { GOLEM_SNAPSHOT_SIZE } from "../../peer/Golem.ts";
import { ASSET_ID_FIELD } from "./asset.ts";

export function registerSnapshotTools(
  server: McpServer,
  session: GolemSession
): void {
  server.registerTool(
    "render_snapshot",
    {
      description: "Look at how an asset renders in your owner's studio, " +
        "to check your work for visual artefacts: holes, wrong colors or " +
        "textures, misplaced parts. Answers one PNG image. \"editor\" is " +
        "the asset's open editor seen from its own camera, with its " +
        "lighting, grids and gizmos, but without post-processing; the editor " +
        "must be on screen. The other views frame the asset alone from a " +
        "fixed side, for kinds the asset browser previews in 3D (voxel " +
        "models, voxel maps, models), and need no open editor. Several " +
        "views come as one labelled grid, so ask for them together.",
      inputSchema: z.object({
        assetId: ASSET_ID_FIELD,
        views: z.array(z.enum(STUDIO_SNAPSHOT_VIEWS))
          .min(1)
          .max(STUDIO_SNAPSHOT_VIEWS.length)
          .optional()
          .describe("The views to show. Leave it out for \"editor\" when the " +
            "asset's editor is on screen in the studio, else \"iso\"."),
        size: z.int()
          .min(STUDIO_SNAPSHOT_MIN_SIZE)
          .max(STUDIO_SNAPSHOT_MAX_SIZE)
          .default(GOLEM_SNAPSHOT_SIZE)
          .describe("Long edge of the whole image in pixels. Smaller costs " +
            "fewer tokens.")
      }),
      annotations: {
        readOnlyHint: true
      }
    },
    async({ assetId, views, size }) => {
      const golem = await session.golem();
      const snapshot = await golem.snapshot(assetId, { views, size });

      return {
        content: [
          {
            type: "image",
            data: Buffer.from(snapshot.bytes).toString("base64"),
            mimeType: snapshot.type
          },
          {
            type: "text",
            text: JSON.stringify({
              views: snapshot.views,
              width: snapshot.width,
              height: snapshot.height
            })
          }
        ]
      };
    }
  );
}
