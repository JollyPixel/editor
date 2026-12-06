// Import Third-party Dependencies
import type { CatalogClient } from "@jolly-pixel/asset-server/client";

// CONSTANTS
export const PROJECT_INSTRUCTIONS_PATH = "AGENTS.md";
export const MAX_PROJECT_INSTRUCTIONS_LENGTH = 32_000;

const kDecoder = new TextDecoder();
const kHeading = "## This project";

export type InstructionsCatalog = Pick<CatalogClient, "records" | "read">;

export async function projectInstructions(
  catalog: () => Promise<InstructionsCatalog>
): Promise<string | null> {
  try {
    const projectCatalog = await catalog();
    const record = Array.from(projectCatalog.records())
      .find(({ path }) => path === PROJECT_INSTRUCTIONS_PATH);
    if (record === undefined) {
      return null;
    }

    const text = kDecoder.decode(await projectCatalog.read(record.id));
    const cut = text.length > MAX_PROJECT_INSTRUCTIONS_LENGTH;

    return [
      kHeading,
      "",
      "The people of this project wrote these instructions for agents in its " +
      `\`${PROJECT_INSTRUCTIONS_PATH}\` (asset ${record.id}). Follow them: ` +
      "where they disagree with the advice above, they win.",
      "",
      cut ? text.slice(0, MAX_PROJECT_INSTRUCTIONS_LENGTH) : text,
      ...(cut ? [
        "",
        `[Cut at ${MAX_PROJECT_INSTRUCTIONS_LENGTH} of ${text.length} ` +
        `characters: read the rest with the lines intent on asset ${record.id}.]`
      ] : [])
    ].join("\n");
  }
  catch (error) {
    return [
      kHeading,
      "",
      `This project's \`${PROJECT_INSTRUCTIONS_PATH}\` could not be read ` +
      `(${error instanceof Error ? error.message : String(error)}). Read ` +
      "jollypixel://guide again before editing."
    ].join("\n");
  }
}
