// Import Internal Dependencies
import type { ScriptDiagnostic } from "../../diagnostics/ScriptDiagnostic.schema.ts";
import type { LintScriptOptions } from "../LintScriptOptions.ts";

export function lintScript(
  _text: string,
  _options?: LintScriptOptions
): Promise<ScriptDiagnostic[] | null> {
  return Promise.resolve(null);
}
