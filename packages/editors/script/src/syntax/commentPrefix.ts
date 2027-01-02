// Import Internal Dependencies
import type { ScriptLanguage } from "./highlight.ts";

// CONSTANTS
const kPrefixes: Partial<Record<ScriptLanguage, string>> = {
  javascript: "//",
  typescript: "//",
  wgsl: "//",
  toml: "#",
  yaml: "#"
};

export function commentPrefix(
  language: ScriptLanguage
): string | null {
  return kPrefixes[language] ?? null;
}
