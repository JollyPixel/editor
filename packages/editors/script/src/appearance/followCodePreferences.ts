// Import Third-party Dependencies
import type { Preferences } from "@jolly-pixel/preferences";

// Import Internal Dependencies
import type { ScriptCode } from "../panes/code/ScriptCode.ts";
import {
  CODE_PREFERENCES,
  type CodePreferences
} from "../preferences.ts";
import { CodeAppearance } from "./CodeAppearance.ts";

export interface FollowCodePreferencesOptions {
  preferences: Pick<Preferences, "values" | "watch">;
  page: Pick<HTMLElement, "style">;
  code: Pick<ScriptCode, "preferences">;
}

export function followCodePreferences(
  options: FollowCodePreferencesOptions
): () => void {
  const { preferences, page, code } = options;
  function follow(
    values: CodePreferences
  ): void {
    new CodeAppearance(values).applyTo(page.style);
    code.preferences = values;
  }

  follow(preferences.values(CODE_PREFERENCES));

  return preferences.watch(CODE_PREFERENCES, follow);
}
