// Import Node.js Dependencies
import fs from "node:fs/promises";

// Import Third-party Dependencies
import type { PreferenceOverrides } from "@jolly-pixel/preferences";
import { preferenceOverridesSchema } from "@jolly-pixel/server";
import { TaskChain } from "@jolly-pixel/utils";
import { writeFileAtomic } from "@openally/atomic-fs";
import * as z from "zod";

// Import Internal Dependencies
import { PreferencesStoreError } from "./errors/PreferencesStoreError.ts";

// CONSTANTS
const kPreferencesSchema = z.object({
  version: z.literal(1),
  scopes: z.record(z.string(), preferenceOverridesSchema)
});

type StoredScopes = Record<string, PreferenceOverrides>;

export class PreferencesStore {
  #file: string;
  #scopes: Promise<StoredScopes> | null = null;
  #saves = new TaskChain();

  constructor(
    file: string
  ) {
    this.#file = file;
  }

  async read(): Promise<StoredScopes> {
    return structuredClone(await this.#loaded());
  }

  async write(
    scope: string,
    overrides: PreferenceOverrides
  ): Promise<void> {
    const scopes = await this.#loaded();
    scopes[scope] = structuredClone(overrides);
    const text = `${JSON.stringify({
      version: 1,
      scopes
    }, null, 2)}\n`;
    await this.#saves.run(() => writeFileAtomic(this.#file, text, {
      mkdir: true
    }));
  }

  #loaded(): Promise<StoredScopes> {
    this.#scopes ??= readScopes(this.#file);

    return this.#scopes;
  }
}

async function readScopes(
  file: string
): Promise<StoredScopes> {
  let text: string;
  try {
    text = await fs.readFile(file, "utf8");
  }
  catch (error) {
    if (isMissing(error)) {
      return {};
    }

    throw error;
  }

  try {
    return kPreferencesSchema.parse(JSON.parse(text)).scopes;
  }
  catch (error) {
    throw new PreferencesStoreError(
      `"${file}" is not a preferences file.`,
      error
    );
  }
}

function isMissing(
  error: unknown
): boolean {
  return error instanceof Error &&
    "code" in error &&
    error.code === "ENOENT";
}
