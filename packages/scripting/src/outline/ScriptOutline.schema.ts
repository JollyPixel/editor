// Import Third-party Dependencies
import type { Infer } from "@jolly-pixel/network";
import * as z from "zod/mini";

// CONSTANTS
const kScalarSchema = z.union([z.number(), z.string(), z.boolean()]);

export const scriptPropertyValueSchema = z.union([
  kScalarSchema,
  z.array(kScalarSchema),
  z.record(z.string(), kScalarSchema)
]);

const kPropertyShape = {
  key: z.string(),
  label: z.string(),
  description: z.string(),
  default: z.nullable(scriptPropertyValueSchema)
};

export const scriptPropertySchema = z.union([
  z.object({
    ...kPropertyShape,
    type: z.string(),
    gizmo: z.optional(z.literal("point"))
  }),
  z.object({
    ...kPropertyShape,
    component: z.string()
  })
]);

export const scriptParameterSchema = z.object({
  name: z.string(),
  type: z.string()
});

export const scriptMemberSchema = z.object({
  key: z.string(),
  params: z.array(scriptParameterSchema)
});

export const scriptBehaviorSchema = z.object({
  name: z.string(),
  certain: z.boolean(),
  bases: z.array(z.string()),
  requires: z.array(z.string()),
  properties: z.array(scriptPropertySchema),
  signals: z.array(scriptMemberSchema),
  methods: z.array(scriptMemberSchema)
});

export const scriptOutlineSchema = z.object({
  behaviors: z.array(scriptBehaviorSchema),
  signals: z.array(scriptMemberSchema)
});

export type ScriptPropertyValue = Infer<typeof scriptPropertyValueSchema>;
export type ScriptProperty = Infer<typeof scriptPropertySchema>;
export type ScriptParameter = Infer<typeof scriptParameterSchema>;
export type ScriptMember = Infer<typeof scriptMemberSchema>;
export type ScriptBehavior = Infer<typeof scriptBehaviorSchema>;
export type ScriptOutline = Infer<typeof scriptOutlineSchema>;
