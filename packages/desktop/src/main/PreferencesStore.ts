// Import Third-party Dependencies
import type { PreferenceOverrides } from "@jolly-pixel/preferences";
import { preferenceOverridesSchema } from "@jolly-pixel/server";
import * as z from "zod";

// Import Internal Dependencies
import { JsonFile } from "../common/JsonFile.ts";

// CONSTANTS
const kPreferencesSchema = z.object({
  version: z.literal(1),
  scopes: z.record(z.string(), preferenceOverridesSchema)
});

type StoredScopes = Record<string, PreferenceOverrides>;

export class PreferencesStore {
  #file: JsonFile<z.infer<typeof kPreferencesSchema>>;
  #scopes: Promise<StoredScopes> | null = null;

  constructor(
    path: string
  ) {
    this.#file = new JsonFile(path, kPreferencesSchema);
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
    await this.#file.write({
      version: 1,
      scopes
    });
  }

  #loaded(): Promise<StoredScopes> {
    this.#scopes ??= this.#file.read().then(
      (stored) => stored?.scopes ?? {}
    );

    return this.#scopes;
  }
}
