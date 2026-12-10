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
import { Tour } from "../tour/Tour.ts";
import { WelcomeDefinitionError } from "./errors/WelcomeDefinitionError.ts";

// CONSTANTS
const kPathSchema = z.pipe(
  z.object({
    id: NON_BLANK,
    title: NON_BLANK,
    body: z.string(),
    effort: z.optional(NON_BLANK),
    tours: z.array(
      z.custom<Tour>((value) => value instanceof Tour, "must be a Tour")
    ).check(z.check(uniqueIds))
  }),
  z.transform((path): WelcomePath => Object.freeze({
    id: path.id,
    title: path.title,
    body: path.body,
    effort: path.effort ?? null,
    tours: Object.freeze([...path.tours])
  }))
);
const kWelcomeSchema = z.object({
  id: DOTTED_ID,
  version: POSITIVE_INTEGER,
  title: NON_BLANK,
  body: z.string(),
  paths: z.array(kPathSchema).check(
    z.minLength(1, "must hold at least one path"),
    z.check(uniqueIds)
  ),
  recommended: z.optional(z.string())
}).check(z.check((context) => {
  const { paths, recommended } = context.value;
  if (
    recommended !== undefined &&
    !paths.some((path) => path.id === recommended)
  ) {
    context.issues.push({
      code: "custom",
      input: recommended,
      path: ["recommended"],
      message: `names no path: "${recommended}"`
    });
  }
}));

export interface WelcomePathOptions {
  id: string;
  title: string;
  body: string;
  effort?: string;
  tours: readonly Tour[];
}

export interface WelcomePath {
  readonly id: string;
  readonly title: string;
  readonly body: string;
  readonly effort: string | null;
  readonly tours: readonly Tour[];
}

export interface WelcomeOptions {
  id: string;
  version: number;
  title: string;
  body: string;
  paths: readonly WelcomePathOptions[];
  /**
   * @default the first path
   */
  recommended?: string;
}

export class Welcome implements Iterable<WelcomePath> {
  readonly id: string;
  readonly version: number;
  readonly title: string;
  readonly body: string;
  readonly paths: readonly WelcomePath[];
  readonly recommended: WelcomePath;

  constructor(
    options: WelcomeOptions
  ) {
    const parsed = kWelcomeSchema.safeParse(options);
    if (!parsed.success) {
      const [issue] = parsed.error.issues;
      throw new WelcomeDefinitionError(
        options.id,
        fieldPath(issue.path),
        issue.message
      );
    }

    const { paths, recommended } = parsed.data;
    this.id = parsed.data.id;
    this.version = parsed.data.version;
    this.title = parsed.data.title;
    this.body = parsed.data.body;
    this.paths = Object.freeze(paths);
    this.recommended = paths.find((path) => path.id === recommended) ?? paths[0];
  }

  path(
    id: string
  ): WelcomePath | null {
    return this.paths.find((path) => path.id === id) ?? null;
  }

  * [Symbol.iterator](): IterableIterator<WelcomePath> {
    yield* this.paths;
  }
}
