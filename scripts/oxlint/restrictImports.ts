// Import Third-party Dependencies
import type { OxlintOverride } from "oxlint";

export interface ImportRestriction {
  files: string[];
  group?: string[];
  regex?: string;
  allowTypeImports?: boolean;
  message: string;
}

export function restrictImports(
  restriction: ImportRestriction
): OxlintOverride {
  const { files, ...pattern } = restriction;

  return {
    files,
    rules: {
      "no-restricted-imports": [
        "error", {
          patterns: [pattern]
        }
      ]
    }
  };
}
