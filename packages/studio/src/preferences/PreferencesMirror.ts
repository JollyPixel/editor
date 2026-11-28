// Import Third-party Dependencies
import type {
  PreferenceOverrides,
  Preferences
} from "@jolly-pixel/preferences";
import type { PreferenceScopes } from "@jolly-pixel/server";

// CONSTANTS
export const PREFERENCES_MIRROR_KEY = "jollyPixelPreferencesMirror";

export type MirroredPreferences = Record<string, PreferenceOverrides>;

export interface PreferencesMirror {
  read(): Promise<MirroredPreferences>;
  write(
    scope: string,
    overrides: PreferenceOverrides
  ): Promise<void>;
}

declare global {
  interface Window {
    [PREFERENCES_MIRROR_KEY]?: PreferencesMirror;
  }
}

export function restoreMirrored(
  preferences: Preferences,
  scopes: Pick<PreferenceScopes, "find">,
  mirrored: MirroredPreferences
): void {
  for (const [name, overrides] of Object.entries(mirrored)) {
    const scope = scopes.find(name);
    if (scope !== undefined) {
      preferences.replace(scope, scope.prune(overrides));
    }
  }
}
