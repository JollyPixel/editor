// Import Third-party Dependencies
import * as z from "zod";
import { JOIN_MODES } from "@jolly-pixel/accounts";
import { DEFAULT_SNAPSHOT_POLICY } from "@jolly-pixel/asset-server/client";
import {
  DEFAULT_LOOP,
  DEFAULT_PHYSICS,
  gameSectionSchema,
  loopSectionSchema,
  physicsSectionSchema
} from "@jolly-pixel/game";

// Import Internal Dependencies
import { rightSchema } from "./ProjectRights.ts";

// CONSTANTS
export const PROJECT_DESCRIPTION_MAX_LENGTH = 280;
export const PROJECT_LINKS_MAX = 8;
export const PROJECT_LINK_MAX_LENGTH = 2_048;
export const RENDER_LAYER_COUNT = 32;
export const COLLISION_LAYER_COUNT = 16;
export const LAYER_NAME_MAX_LENGTH = 32;

export const accessSectionSchema = z.object({
  defaultRole: z.string().min(1),
  roles: z.record(
    z.string().min(1),
    z.record(z.string().min(1), rightSchema)
  ),
  join: z.enum(JOIN_MODES),
  listed: z.boolean(),
  guests: z.boolean(),
  description: z.string().max(PROJECT_DESCRIPTION_MAX_LENGTH)
});

export const kindFilterSchema = z.object({
  hidden: z.array(z.string().min(1))
});

const kLayerNameSchema = z.string().trim().max(LAYER_NAME_MAX_LENGTH);

export const layersSectionSchema = z.object({
  render: z.array(kLayerNameSchema).max(RENDER_LAYER_COUNT),
  collision: z.array(kLayerNameSchema).max(COLLISION_LAYER_COUNT)
});

export const DEFAULT_LAYERS: Readonly<LayersSection> = Object.freeze({
  render: [],
  collision: []
});

export const snapshotSectionSchema = z.object({
  delay: z.int().nonnegative(),
  maxDelay: z.int().nonnegative()
});

export const projectLinkSchema = z.url({
  protocol: /^https?$/u
})
  .transform((value) => new URL(value).href)
  .pipe(z.string().max(PROJECT_LINK_MAX_LENGTH));

export const linksSectionSchema = z.array(projectLinkSchema)
  .max(PROJECT_LINKS_MAX)
  .refine(
    (links) => new Set(links).size === links.length,
    "a project lists each link once"
  );

export const auditSectionSchema = z.object({
  keepRowsDays: z.int().positive().nullable(),
  keepVersionsDays: z.int().positive().nullable()
});

export const DEFAULT_AUDIT_SECTION: Readonly<AuditSection> = Object.freeze({
  keepRowsDays: null,
  keepVersionsDays: 30
});

export const projectSectionsSchema = z.object({
  kindFilter: kindFilterSchema,
  game: gameSectionSchema,
  physics: physicsSectionSchema,
  layers: layersSectionSchema,
  loop: loopSectionSchema,
  snapshot: snapshotSectionSchema,
  audit: auditSectionSchema,
  links: linksSectionSchema
});

export const DEFAULT_PROJECT_SECTIONS: Readonly<ProjectSections> = Object.freeze({
  kindFilter: Object.freeze({
    hidden: []
  }),
  game: Object.freeze({
    start: null
  }),
  physics: DEFAULT_PHYSICS,
  layers: DEFAULT_LAYERS,
  loop: DEFAULT_LOOP,
  snapshot: DEFAULT_SNAPSHOT_POLICY,
  audit: DEFAULT_AUDIT_SECTION,
  links: []
});

export type AccessSection = z.infer<typeof accessSectionSchema>;
export type KindFilterSection = z.infer<typeof kindFilterSchema>;
export type LayersSection = z.infer<typeof layersSectionSchema>;
export type SnapshotSection = z.infer<typeof snapshotSectionSchema>;
export type AuditSection = z.infer<typeof auditSectionSchema>;
export type LinksSection = z.infer<typeof linksSectionSchema>;
export type ProjectSections = z.infer<typeof projectSectionsSchema>;
