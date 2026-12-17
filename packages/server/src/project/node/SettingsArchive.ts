// Import Third-party Dependencies
import * as z from "zod";

// Import Internal Dependencies
import type { SettingsSectionName } from "../api.ts";
import { kindOptionsSchema } from "../KindOptions.ts";
import {
  accessSectionSchema,
  projectSectionsSchema
} from "../ProjectSections.ts";
import { InvalidSettingsError } from "./errors/InvalidSettingsError.ts";
import type { Project } from "./Project.ts";

// CONSTANTS
const kVersion = 1;
const kServerSections = {
  snapshot: true,
  audit: true
} as const;
const kArchivedSections = {
  kinds: kindOptionsSchema,
  access: accessSectionSchema.pick({
    description: true
  }),
  ...projectSectionsSchema.omit(kServerSections).shape
} satisfies Record<Exclude<SettingsSectionName, ServerSection>, z.ZodType>;
const kArchivedSettingsSchema = z.object({
  version: z.literal(kVersion),
  sections: z.object(kArchivedSections).partial()
});

type ServerSection = keyof typeof kServerSections;

export type ArchivedSections = z.infer<typeof kArchivedSettingsSchema>["sections"];

export interface ArchivedSettings {
  version: typeof kVersion;
  sections: Required<ArchivedSections>;
}

export function archivedSettings(
  project: Project
): ArchivedSettings {
  const {
    kindFilter,
    game,
    physics,
    layers,
    loop,
    voxels,
    links
  } = project.sections();

  return {
    version: kVersion,
    sections: {
      kinds: project.kindOptions(),
      access: {
        description: project.access.toJSON().description
      },
      kindFilter,
      game,
      physics,
      layers,
      loop,
      voxels,
      links
    }
  };
}

export function readArchivedSettings(
  value: unknown
): ArchivedSections {
  if (value === undefined) {
    return {};
  }

  const parsed = kArchivedSettingsSchema.safeParse(value);
  if (!parsed.success) {
    throw new InvalidSettingsError(
      `the archived project settings are invalid:\n${z.prettifyError(parsed.error)}`
    );
  }

  return parsed.data.sections;
}
