// Import Third-party Dependencies
import {
  PROJECT_SLUG_MAX_LENGTH,
  projectRefSchema
} from "@jolly-pixel/server";

// CONSTANTS
const kSlug = projectRefSchema.shape.slug;
const kArchiveExtension = /\.zip$/i;
const kMalformed = `Use up to ${PROJECT_SLUG_MAX_LENGTH} letters, digits, ` +
  "dots, dashes or underscores, starting with a letter or digit.";

export function slugProblem(
  slug: string,
  taken: readonly string[]
): string | null {
  if (!kSlug.safeParse(slug).success) {
    return kMalformed;
  }
  if (taken.includes(slug)) {
    return `A project is already named "${slug}".`;
  }

  return null;
}

export function isProjectArchive(
  fileName: string
): boolean {
  return kArchiveExtension.test(fileName);
}

export function slugFromArchive(
  fileName: string
): string {
  return fileName
    .replace(kArchiveExtension, "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^\w.-]+/g, "-")
    .replace(/^[^A-Za-z0-9]+/, "")
    .slice(0, PROJECT_SLUG_MAX_LENGTH)
    .replace(/[-.]+$/, "");
}
