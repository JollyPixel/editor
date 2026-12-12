// Import Third-party Dependencies
import * as z from "zod/mini";

// Import Internal Dependencies
import { metricDescriptionSchema } from "../metrics/MetricDefinition.schema.ts";
import {
  CAPTURE_VERSION,
  Capture
} from "./Capture.ts";

// CONSTANTS
const kIntervalShape = {
  start: z.number(),
  duration: z.number()
};
const kCaptureSchema = z.object({
  version: z.literal(CAPTURE_VERSION),
  startedAt: z.iso.datetime(),
  metrics: z.array(z.pick(metricDescriptionSchema, {
    id: true,
    label: true,
    unit: true,
    group: true,
    better: true
  })),
  samples: z.array(z.object({
    time: z.number(),
    values: z.record(z.string(), z.number())
  })),
  frames: z.array(z.object(kIntervalShape)),
  spans: z.array(z.object({
    name: z.string(),
    track: z.string(),
    ...kIntervalShape,
    args: z.optional(z.record(z.string(), z.union([z.number(), z.string()])))
  }))
});

export function parseCapture(
  value: unknown
): Capture {
  const result = kCaptureSchema.safeParse(value);
  if (!result.success) {
    throw new Error(`Invalid capture:\n${z.prettifyError(result.error)}`);
  }

  return new Capture({
    ...result.data,
    startedAt: Date.parse(result.data.startedAt)
  });
}
