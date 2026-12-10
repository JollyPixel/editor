// Import Third-party Dependencies
import * as z from "zod/mini";

// Import Internal Dependencies
import {
  DOTTED_ID,
  NON_BLANK,
  POSITIVE_INTEGER,
  fieldPath,
  uniqueIds
} from "../definition.ts";
import { TourDefinitionError } from "./errors/TourDefinitionError.ts";
import { TargetPath } from "./TargetPath.ts";
import type {
  StepEnter,
  StepTarget,
  StepUntil,
  StepWhen,
  TargetLocator,
  TourStep,
  TourStepOptions
} from "./TourStep.ts";

// CONSTANTS
const kTargetSchema = z.pipe(
  z.union([
    z.array(NON_BLANK).check(z.minLength(1, "must hold at least one selector")),
    z.custom<TargetLocator>(isFunction)
  ], { error: "must be a list of selectors or a function" }),
  z.transform((target): StepTarget => (typeof target === "function" ?
    target :
    new TargetPath(target)))
);
const kStepSchema = z.pipe(
  z.object({
    id: NON_BLANK,
    title: NON_BLANK,
    body: z.string(),
    image: z.optional(z.object({
      src: NON_BLANK,
      alt: z.string(),
      width: z.optional(z.number()),
      height: z.optional(z.number())
    })),
    target: z.optional(kTargetSchema),
    side: z.optional(z.enum(["above", "below", "left", "right"])),
    when: z.optional(z.custom<StepWhen>(isFunction, "must be a function")),
    enter: z.optional(z.custom<StepEnter>(isFunction, "must be a function")),
    until: z.optional(z.custom<StepUntil>(isFunction, "must be a function"))
  }),
  z.transform((step): TourStep => Object.freeze({
    id: step.id,
    title: step.title,
    body: step.body,
    image: step.image === undefined ? null : Object.freeze(step.image),
    target: step.target ?? null,
    side: step.side ?? "below",
    when: step.when ?? null,
    enter: step.enter ?? null,
    until: step.until ?? null
  }))
);
const kTourSchema = z.object({
  id: DOTTED_ID,
  version: POSITIVE_INTEGER,
  title: NON_BLANK,
  steps: z.array(kStepSchema).check(
    z.minLength(1, "must hold at least one step"),
    z.check(uniqueIds)
  )
});

export interface TourOptions {
  id: string;
  version: number;
  title: string;
  steps: readonly TourStepOptions[];
}

export class Tour implements Iterable<TourStep> {
  readonly id: string;
  readonly version: number;
  readonly title: string;
  readonly steps: readonly TourStep[];

  constructor(
    options: TourOptions
  ) {
    const parsed = kTourSchema.safeParse(options);
    if (!parsed.success) {
      const [issue] = parsed.error.issues;
      throw new TourDefinitionError(
        options.id,
        fieldPath(issue.path),
        issue.message
      );
    }

    this.id = parsed.data.id;
    this.version = parsed.data.version;
    this.title = parsed.data.title;
    this.steps = Object.freeze(parsed.data.steps);
  }

  stepIndex(
    stepId: string
  ): number {
    return this.steps.findIndex((step) => step.id === stepId);
  }

  * [Symbol.iterator](): IterableIterator<TourStep> {
    yield* this.steps;
  }
}

function isFunction(
  value: unknown
): boolean {
  return typeof value === "function";
}
