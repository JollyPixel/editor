// Import Third-party Dependencies
import * as z from "zod";

// CONSTANTS
export const BUILT_IN_PHYSICS_ENGINES = ["rapier", "box3d"] as const;
export const FRAME_RATE_MODES = ["adaptive", "display", "capped"] as const;
export const MAX_FIXED_FPS = 240;
const kPackageNameMaxLength = 214;
const kPackageName = /^(?:@[a-z0-9~-][a-z0-9._~-]*\/)?[a-z0-9~-][a-z0-9._~-]*$/;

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

export const runtimeOptionsSchema = z.record(z.string(), z.unknown());

export const gameSettingsSchema = z.object({
  physics: physicsSectionSchema,
  loop: loopSectionSchema,
  runtimeOptions: runtimeOptionsSchema
});

export const physicsPackageSchema = z.object({
  name: z.string(),
  label: z.string()
});

export type BuiltInPhysicsEngine = typeof BUILT_IN_PHYSICS_ENGINES[number];
export type PhysicsEngine = string;
export type PhysicsPackage = z.infer<typeof physicsPackageSchema>;
export type FrameRateMode = typeof FRAME_RATE_MODES[number];
export type GameSection = z.infer<typeof gameSectionSchema>;
export type PhysicsSection = z.infer<typeof physicsSectionSchema>;
export type LoopSection = z.infer<typeof loopSectionSchema>;
export type RuntimeOptions = z.infer<typeof runtimeOptionsSchema>;
export type GameSettings = Readonly<z.infer<typeof gameSettingsSchema>>;

export interface ProjectGameSettings extends GameSettings {
  readonly game: GameSection;
}

export function isBuiltInPhysics(
  engine: PhysicsEngine
): engine is BuiltInPhysicsEngine {
  return BUILT_IN_PHYSICS_ENGINES.some((builtIn) => builtIn === engine);
}
