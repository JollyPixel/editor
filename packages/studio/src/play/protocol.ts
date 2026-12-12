// Import Third-party Dependencies
import { metricDescriptionSchema } from "@jolly-pixel/profiler";
import * as z from "zod/mini";

// CONSTANTS
export const PLAY_WINDOW = "jolly-play";
export const PLAY_START = "jolly-play-start";
export const PLAY_LOGS = "jolly-play-logs";
export const PLAY_STATS = "jolly-play-stats";
export const PLAY_RECORDING = "jolly-play-recording";
export const PLAY_STATS_PARAM = "stats";
export const PLAY_PROFILE_PARAM = "profile";
export const PLAY_LOG_LEVELS = ["debug", "log", "info", "warn", "error"] as const;
export const PLAY_LOG_SOURCES = ["console", "logger", "uncaught"] as const;

const kFrameSchema = z.object({
  call: z.string(),
  file: z.string(),
  line: z.number(),
  column: z.number(),
  script: z.nullable(z.string())
});
const kEntrySchema = z.object({
  level: z.enum(PLAY_LOG_LEVELS),
  source: z.enum(PLAY_LOG_SOURCES),
  namespace: z.string(),
  message: z.string(),
  time: z.number(),
  frames: z.array(kFrameSchema)
});
const kStatsFrameSchema = z.object({
  start: z.number(),
  duration: z.number()
});
const kStatsSpanSchema = z.object({
  name: z.string(),
  track: z.optional(z.string()),
  start: z.number(),
  duration: z.number(),
  args: z.optional(z.record(z.string(), z.union([z.number(), z.string()])))
});
const kPlayMessageSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal(PLAY_START),
    scene: z.string(),
    time: z.number()
  }),
  z.object({
    type: z.literal(PLAY_LOGS),
    entries: z.array(kEntrySchema)
  }),
  z.object({
    type: z.literal(PLAY_STATS),
    timeOrigin: z.number(),
    metrics: z.nullable(z.array(metricDescriptionSchema)),
    snapshot: z.record(z.string(), z.number()),
    frames: z.array(kStatsFrameSchema),
    spans: z.array(kStatsSpanSchema)
  })
]);
const kPlayControlSchema = z.object({
  type: z.literal(PLAY_RECORDING),
  recording: z.boolean()
});

export type PlayLogLevel = typeof PLAY_LOG_LEVELS[number];
export type PlayLogSource = typeof PLAY_LOG_SOURCES[number];
export type PlayFrame = z.output<typeof kFrameSchema>;
export type PlayLogEntry = z.output<typeof kEntrySchema>;
export type PlayStatsFrame = z.output<typeof kStatsFrameSchema>;
export type PlayStatsSpan = z.output<typeof kStatsSpanSchema>;
export type PlayMessage = z.output<typeof kPlayMessageSchema>;
export type PlayStatsMessage = Extract<PlayMessage, { type: typeof PLAY_STATS; }>;
export type PlayControl = z.output<typeof kPlayControlSchema>;

export function parsePlayMessage(
  data: unknown
): PlayMessage | undefined {
  const parsed = kPlayMessageSchema.safeParse(data);

  return parsed.success ? parsed.data : undefined;
}

export function parsePlayControl(
  data: unknown
): PlayControl | undefined {
  const parsed = kPlayControlSchema.safeParse(data);

  return parsed.success ? parsed.data : undefined;
}
