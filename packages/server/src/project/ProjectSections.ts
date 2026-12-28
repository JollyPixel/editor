// Import Third-party Dependencies
import * as z from "zod";
import { JOIN_MODES } from "@jolly-pixel/accounts";
import { DEFAULT_SNAPSHOT_POLICY } from "@jolly-pixel/asset-server/client";

// Import Internal Dependencies
import { rightSchema } from "./ProjectRights.ts";

// CONSTANTS
export const BUILT_IN_PHYSICS_ENGINES = ["rapier", "box3d"] as const;
export const FRAME_RATE_MODES = ["adaptive", "display", "capped"] as const;
export const MAX_FIXED_FPS = 240;
export const PROJECT_DESCRIPTION_MAX_LENGTH = 280;
export const PROJECT_LINKS_MAX = 8;
export const PROJECT_LINK_MAX_LENGTH = 2_048;
export const RENDER_LAYER_COUNT = 32;
export const COLLISION_LAYER_COUNT = 16;
export const LAYER_NAME_MAX_LENGTH = 32;
const kPackageNameMaxLength = 214;
const kPackageName = /^(?:@[a-z0-9~-][a-z0-9._~-]*\/)?[a-z0-9~-][a-z0-9._~-]*$/;

export const accessSectionSchema = z.object({
  defaultRole: z.string().min(1),
  roles: z.record(
    z.string().min(1),
    z.record(z.string().min(1), rightSchema)
  ),
  join: z.enum(JOIN_MODES),
  listed: z.boolean(),
  description: z.string().max(PROJECT_DESCRIPTION_MAX_LENGTH)
});

export const kindFilterSchema = z.object({
  hidden: z.array(z.string().min(1))
});

export const gameSectionSchema = z.object({
  start: z.string().min(1).nullable()
});

export const physicsSectionSchema = z.object({
  engine: z.string().max(kPackageNameMaxLength).regex(kPackageName),
  gravity: z.object({
    x: z.number(),
    y: z.number(),
    z: z.number()
  })
});

export const DEFAULT_PHYSICS: Readonly<PhysicsSection> = Object.freeze({
  engine: "rapier",
  gravity: Object.freeze({
    x: 0,
    y: -9.81,
    z: 0
  })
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

export const loopSectionSchema = z.object({
  fixedFps: z.int().min(1).max(MAX_FIXED_FPS),
  frameRate: z.enum(FRAME_RATE_MODES),
  maxFps: z.int().positive(),
  smoothPacing: z.boolean()
});

export const DEFAULT_LOOP: Readonly<LoopSection> = Object.freeze({
  fixedFps: 60,
  frameRate: "adaptive",
  maxFps: 60,
  smoothPacing: false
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
export type GameSection = z.infer<typeof gameSectionSchema>;
export type BuiltInPhysicsEngine = typeof BUILT_IN_PHYSICS_ENGINES[number];
export type PhysicsEngine = string;
export type PhysicsSection = z.infer<typeof physicsSectionSchema>;
export type LayersSection = z.infer<typeof layersSectionSchema>;
export type FrameRateMode = typeof FRAME_RATE_MODES[number];
export type LoopSection = z.infer<typeof loopSectionSchema>;
export type SnapshotSection = z.infer<typeof snapshotSectionSchema>;
export type AuditSection = z.infer<typeof auditSectionSchema>;
export type LinksSection = z.infer<typeof linksSectionSchema>;
export type ProjectSections = z.infer<typeof projectSectionsSchema>;

export function isBuiltInPhysics(
  engine: PhysicsEngine
): engine is BuiltInPhysicsEngine {
  return BUILT_IN_PHYSICS_ENGINES.some((builtIn) => builtIn === engine);
}
