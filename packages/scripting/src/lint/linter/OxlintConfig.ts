// Import Third-party Dependencies
import ts from "typescript";
import * as z from "zod/mini";

// Import Internal Dependencies
import { OXLINT_CONFIG_FILE } from "../LintScriptOptions.ts";
import { OxlintConfigError } from "./errors/OxlintConfigError.ts";

// CONSTANTS
const kSettings = z.record(z.string(), z.unknown());
const kPlugins = z.array(z.string());
const kOverrideSchema = z.strictObject({
  files: z.array(z.string()),
  excludeFiles: z.optional(z.array(z.string())),
  plugins: z.optional(kPlugins),
  rules: z.optional(kSettings),
  env: z.optional(kSettings),
  globals: z.optional(kSettings)
});
const kConfigSchema = z.strictObject({
  $schema: z.optional(z.string()),
  plugins: z.optional(kPlugins),
  categories: z.optional(kSettings),
  rules: z.optional(kSettings),
  settings: z.optional(kSettings),
  env: z.optional(kSettings),
  globals: z.optional(kSettings),
  ignorePatterns: z.optional(z.array(z.string())),
  overrides: z.optional(z.array(kOverrideSchema))
});
const kCodeLoadingKeys = ["jsPlugins", "extends"];

type OxlintConfigData = z.output<typeof kConfigSchema>;

export class OxlintConfig {
  #data: OxlintConfigData;

  static parse(
    text: string
  ): OxlintConfig {
    const { config, error } = ts.parseConfigFileTextToJson(
      OXLINT_CONFIG_FILE,
      text
    );
    if (error !== undefined) {
      throw new OxlintConfigError(
        ts.flattenDiagnosticMessageText(error.messageText, "\n")
      );
    }
    rejectCodeLoading(config);

    const parsed = z.safeParse(kConfigSchema, config);
    if (!parsed.success) {
      throw new OxlintConfigError(z.prettifyError(parsed.error));
    }

    return new OxlintConfig(parsed.data);
  }

  private constructor(
    data: OxlintConfigData
  ) {
    this.#data = data;
  }

  toJSON(): OxlintConfigData {
    return structuredClone(this.#data);
  }
}

function rejectCodeLoading(
  config: unknown
): void {
  const objects = [config];
  if (isObject(config) && Array.isArray(config.overrides)) {
    objects.push(...config.overrides);
  }

  for (const object of objects) {
    const key = kCodeLoadingKeys.find(
      (name) => isObject(object) && Object.hasOwn(object, name)
    );
    if (key !== undefined) {
      throw new OxlintConfigError(
        `"${key}" is not supported: it would load files on the studio's server.`
      );
    }
  }
}

function isObject(
  value: unknown
): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
