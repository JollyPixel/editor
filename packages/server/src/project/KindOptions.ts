// Import Third-party Dependencies
import * as z from "zod";

export const kindOptionsSchema = z.record(
  z.string(),
  z.record(z.string(), z.unknown())
);

export const runtimeOptionsSchema = z.record(z.string(), z.unknown());

export const kindOptionVector2Schema = z.object({
  x: z.number(),
  y: z.number()
});

const kKindOptionFieldShape = {
  path: z.array(z.string()),
  label: z.string(),
  description: z.string().optional()
};
const kKindOptionBoundsShape = {
  min: z.number().optional(),
  max: z.number().optional()
};

export const kindOptionFieldSchema = z.discriminatedUnion("type", [
  z.object({
    ...kKindOptionFieldShape,
    ...kKindOptionBoundsShape,
    type: z.literal("number"),
    default: z.number().optional()
  }),
  z.object({
    ...kKindOptionFieldShape,
    ...kKindOptionBoundsShape,
    type: z.literal("vector2"),
    default: kindOptionVector2Schema
  }),
  z.object({
    ...kKindOptionFieldShape,
    type: z.literal("choice"),
    options: z.array(z.object({
      value: z.string(),
      label: z.string()
    })),
    default: z.string().optional()
  })
]);

export const kindOptionGroupSchema = z.object({
  path: z.array(z.string()),
  label: z.string(),
  fields: z.array(kindOptionFieldSchema)
});

export const kindOptionSectionSchema = z.object({
  label: z.string().nullable(),
  fields: z.array(kindOptionFieldSchema),
  groups: z.array(kindOptionGroupSchema)
});

export type KindOptions = z.infer<typeof kindOptionsSchema>;
export type RuntimeOptions = z.infer<typeof runtimeOptionsSchema>;
export type KindOptionField = z.infer<typeof kindOptionFieldSchema>;
export type KindOptionVector2 = z.infer<typeof kindOptionVector2Schema>;
export type KindOptionValue<
  TField extends KindOptionField = KindOptionField
> = TField extends { type: "vector2"; } ?
  KindOptionVector2 :
  TField extends { type: "choice"; } ? string : number;
export type KindOptionGroup = z.infer<typeof kindOptionGroupSchema>;
export type KindOptionSection = z.infer<typeof kindOptionSectionSchema>;
