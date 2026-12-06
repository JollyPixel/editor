// CONSTANTS
export const OXLINT_CONFIG_FILE = ".oxlintrc.json";

export interface LintScriptOptions {
  /**
   * The asset path, such as "scripts/Player.ts".
   * @default "script.ts"
   */
  path?: string;
  /**
   * The text of the project's `.oxlintrc.json`.
   * @default null
   */
  config?: string | null;
}
