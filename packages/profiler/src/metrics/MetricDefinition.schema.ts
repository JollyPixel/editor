// Import Third-party Dependencies
import * as z from "zod/mini";

// Import Internal Dependencies
import {
  METRIC_AGGREGATIONS,
  METRIC_DIRECTIONS,
  METRIC_UNITS,
  METRIC_VIEWS
} from "./MetricDefinition.ts";

export const metricDescriptionSchema = z.object({
  id: z.string(),
  label: z.string(),
  unit: z.optional(z.enum(METRIC_UNITS)),
  group: z.optional(z.string()),
  min: z.optional(z.number()),
  max: z.optional(z.number()),
  budget: z.optional(z.number()),
  view: z.optional(z.enum(METRIC_VIEWS)),
  better: z.optional(z.enum(METRIC_DIRECTIONS)),
  aggregate: z.optional(z.enum(METRIC_AGGREGATIONS)),
  palette: z.optional(z.object({
    ink: z.optional(z.string()),
    bed: z.optional(z.string())
  })),
  tile: z.optional(z.boolean())
});
