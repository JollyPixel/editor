// Import Node.js Dependencies
import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

// Import Third-party Dependencies
import * as z from "zod/mini";

// Import Internal Dependencies
import type { ScriptDiagnostic } from "../../diagnostics/ScriptDiagnostic.schema.ts";
import {
  OXLINT_CONFIG_FILE,
  type LintScriptOptions
} from "../LintScriptOptions.ts";
import { OxlintConfig } from "./OxlintConfig.ts";
import { OxlintConfigError } from "./errors/OxlintConfigError.ts";

// CONSTANTS
const kOxlint = fileURLToPath(
  new URL("bin/oxlint", import.meta.resolve("oxlint/package.json"))
);
const kDefaultPath = "script.ts";
const kConfigFile = "jolly-pixel.oxlint.json";
const kDefaultConfig = "{}";
const kTimeoutMs = 30_000;
const kMaxOutputBytes = 32 * 1024 * 1024;
const kInheritedVariables = [
  "PATH",
  "SYSTEMROOT",
  "WINDIR",
  "TEMP",
  "TMP",
  "TMPDIR",
  "ELECTRON_RUN_AS_NODE"
];
const kConfigFailure = /^Failed to parse oxlint configuration file\.\s*/;
const kReportSchema = z.object({
  diagnostics: z.array(z.object({
    message: z.string(),
    code: z.optional(z.string()),
    severity: z.string(),
    labels: z.array(z.object({
      span: z.object({
        offset: z.int(),
        length: z.int()
      })
    }))
  }))
});

type OxlintReport = z.output<typeof kReportSchema>;

export async function lintScript(
  text: string,
  options: LintScriptOptions = {}
): Promise<ScriptDiagnostic[] | null> {
  const { path: assetPath = kDefaultPath, config = null } = options;
  const file = relativeFile(assetPath);
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "jolly-pixel-lint-"));
  const written: string[] = [];

  try {
    await fs.mkdir(path.join(dir, path.dirname(file)), { recursive: true });
    await fs.writeFile(path.join(dir, file), text);
    written.push(file);

    let ignored: string | null = null;
    let projectConfig: string | null = null;
    if (config !== null) {
      try {
        projectConfig = JSON.stringify(OxlintConfig.parse(config));
      }
      catch (error) {
        ignored = configErrorReason(error);
      }
    }

    written.push(kConfigFile);
    let report: OxlintReport;
    try {
      report = await oxlint(dir, file, projectConfig ?? kDefaultConfig);
    }
    catch (error) {
      if (projectConfig === null) {
        throw error;
      }
      ignored = configErrorReason(error);
      report = await oxlint(dir, file, kDefaultConfig);
    }

    const diagnostics = toDiagnostics(report, text);

    return ignored === null ?
      diagnostics :
      [ignoredConfigDiagnostic(ignored), ...diagnostics];
  }
  finally {
    await removeWritten(dir, written);
  }
}

function relativeFile(
  assetPath: string
): string {
  const file = path.posix.normalize(assetPath.replaceAll("\\", "/"));
  if (
    file === "." ||
    file === kConfigFile ||
    file.startsWith("../") ||
    file === ".." ||
    path.posix.isAbsolute(file) ||
    path.win32.isAbsolute(file)
  ) {
    throw new TypeError(`"${assetPath}" is not a relative asset path.`);
  }

  return file;
}

function configErrorReason(
  error: unknown
): string {
  if (error instanceof OxlintConfigError) {
    return error.message;
  }

  throw error;
}

function ignoredConfigDiagnostic(
  reason: string
): ScriptDiagnostic {
  return {
    start: 0,
    length: 0,
    severity: "warning",
    message: `The project's ${OXLINT_CONFIG_FILE} is ignored: ${reason}`,
    code: OXLINT_CONFIG_FILE
  };
}

function toDiagnostics(
  report: OxlintReport,
  text: string
): ScriptDiagnostic[] {
  const bytes = Buffer.from(text);

  return report.diagnostics.map((diagnostic) => {
    const span = diagnostic.labels[0]?.span ?? { offset: 0, length: 0 };
    const start = utf16Offset(bytes, span.offset);

    return {
      start,
      length: utf16Offset(bytes, span.offset + span.length) - start,
      severity: diagnostic.severity === "error" ? "error" : "warning",
      message: diagnostic.message,
      code: diagnostic.code ?? null
    };
  });
}

async function oxlint(
  dir: string,
  file: string,
  config: string
): Promise<OxlintReport> {
  await fs.writeFile(path.join(dir, kConfigFile), config);
  const args = [
    kOxlint,
    "--config",
    kConfigFile,
    "--disable-nested-config",
    "--format",
    "json",
    file
  ];
  const options = {
    cwd: dir,
    env: lintEnvironment(),
    timeout: kTimeoutMs,
    maxBuffer: kMaxOutputBytes
  };

  return new Promise((resolve, reject) => {
    execFile(process.execPath, args, options, (error, stdout, stderr) => {
      if (stdout.trimStart().startsWith("{")) {
        resolve(kReportSchema.parse(JSON.parse(stdout)));
      }
      else if (kConfigFailure.test(stdout + stderr)) {
        reject(new OxlintConfigError(oxlintReason(stdout + stderr)));
      }
      else {
        reject(error ?? new Error(`oxlint printed no report: ${stdout}`));
      }
    });
  });
}

function lintEnvironment(): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {};
  for (const name of kInheritedVariables) {
    const value = process.env[name];
    if (value !== undefined) {
      env[name] = value;
    }
  }

  return env;
}

function oxlintReason(
  output: string
): string {
  return output
    .trim()
    .replace(kConfigFailure, "")
    .replace(/^x\s+/, "");
}

async function removeWritten(
  dir: string,
  written: readonly string[]
): Promise<void> {
  for (const file of written) {
    await fs.rm(path.join(dir, file), { force: true });
  }
  const [file] = written;
  if (file !== undefined) {
    for (let parent = path.dirname(file); parent !== "."; parent = path.dirname(parent)) {
      await fs.rmdir(path.join(dir, parent));
    }
  }
  await fs.rmdir(dir);
}

function utf16Offset(
  bytes: Buffer,
  byteOffset: number
): number {
  return bytes.toString("utf-8", 0, byteOffset).length;
}
