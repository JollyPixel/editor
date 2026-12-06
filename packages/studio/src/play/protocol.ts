// Import Third-party Dependencies
import * as z from "zod/mini";

// CONSTANTS
export const PLAY_WINDOW = "jolly-play";
export const PLAY_START = "jolly-play-start";
export const PLAY_LOGS = "jolly-play-logs";
export const PLAY_STATS_PARAM = "stats";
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
const kPlayMessageSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal(PLAY_START),
    scene: z.string(),
    time: z.number()
  }),
  z.object({
    type: z.literal(PLAY_LOGS),
    entries: z.array(kEntrySchema)
  })
]);

export type PlayLogLevel = typeof PLAY_LOG_LEVELS[number];
export type PlayLogSource = typeof PLAY_LOG_SOURCES[number];
export type PlayFrame = z.output<typeof kFrameSchema>;
export type PlayLogEntry = z.output<typeof kEntrySchema>;
export type PlayMessage = z.output<typeof kPlayMessageSchema>;

export function parsePlayMessage(
  data: unknown
): PlayMessage | undefined {
  const parsed = kPlayMessageSchema.safeParse(data);

  return parsed.success ? parsed.data : undefined;
}
