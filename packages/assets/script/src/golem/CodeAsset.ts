// Import Third-party Dependencies
import type {
  ScriptDiagnostic,
  ScriptDiagnosticSeverity
} from "@jolly-pixel/scripting";
import type { ScriptLanguageService } from "@jolly-pixel/scripting/language";

// Import Internal Dependencies
import {
  ScriptLintFeed,
  type SCRIPT_KIND,
  type SHADER_KIND
} from "../network/client.ts";
import { TextAsset } from "./TextAsset.ts";

export type CodeKind =
  | typeof SCRIPT_KIND
  | typeof SHADER_KIND;

export interface CodeDiagnostic {
  /**
   * From 1.
   */
  line: number;
  /**
   * From 1, in UTF-16 code units.
   */
  column: number;
  severity: ScriptDiagnosticSeverity;
  message: string;
  /**
   * The rule, such as `eslint(no-debugger)` or `ts(2322)`.
   */
  code: string | null;
}

export interface CodeCheck {
  errors: number;
  warnings: number;
  diagnostics: CodeDiagnostic[];
  /**
   * `false` when the studio did not answer the lint request in time: the
   * diagnostics then hold the type errors only.
   */
  linted: boolean;
}

interface LintAnswer {
  readonly text: string;
  readonly diagnostics: readonly ScriptDiagnostic[];
}

interface LanguageService {
  readonly path: string;
  readonly service: ScriptLanguageService;
}

// CONSTANTS
const kLintRetryMs = 1_000;
const kLintTimeoutMs = 15_000;

export class CodeAsset<
  TKind extends CodeKind = CodeKind
> extends TextAsset<TKind> {
  #language: Promise<LanguageService> | null = null;

  async check(): Promise<CodeCheck> {
    await this.settled();
    const lint = await this.#lint();
    const text = lint?.text ?? this.text;
    const typeErrors = await this.#typeErrors(text);
    const diagnostics = [...lint?.diagnostics ?? [], ...typeErrors]
      .map((diagnostic) => toCodeDiagnostic(text, diagnostic))
      .sort((left, right) => left.line - right.line || left.column - right.column);

    return {
      errors: diagnostics.filter(({ severity }) => severity === "error").length,
      warnings: diagnostics.filter(({ severity }) => severity === "warning").length,
      diagnostics,
      linted: lint !== null
    };
  }

  override close(): void {
    const language = this.#language;
    this.#language = null;
    void language?.then(({ service }) => service.dispose(), () => undefined);
    super.close();
  }

  async #lint(): Promise<LintAnswer | null> {
    const answer = Promise.withResolvers<LintAnswer | null>();
    const feed = new ScriptLintFeed(this.room, () => this.text);
    feed.on("change", (diagnostics) => answer.resolve({
      text: this.text,
      diagnostics
    }));
    const retry = setInterval(() => feed.request(), kLintRetryMs);
    const timeout = setTimeout(() => answer.resolve(null), kLintTimeoutMs);
    feed.request();
    try {
      return await answer.promise;
    }
    finally {
      clearInterval(retry);
      clearTimeout(timeout);
      feed.dispose();
    }
  }

  async #typeErrors(
    text: string
  ): Promise<ScriptDiagnostic[]> {
    const path = this.studio.catalog.record(this.id)?.path ?? `${this.id}.ts`;
    let language = this.#language === null ? null : await this.#language;
    if (language?.path !== path) {
      language?.service.dispose();
      this.#language = openLanguageService(path);
      language = await this.#language;
    }

    return language.service.diagnostics(text);
  }
}

async function openLanguageService(
  path: string
): Promise<LanguageService> {
  const [{ ScriptLanguageService }, { default: files }] = await Promise.all([
    import("@jolly-pixel/scripting/language"),
    import("@jolly-pixel/scripting/types")
  ]);

  return {
    path,
    service: new ScriptLanguageService(files, path)
  };
}

function toCodeDiagnostic(
  text: string,
  diagnostic: ScriptDiagnostic
): CodeDiagnostic {
  const before = text.slice(0, diagnostic.start);
  const lineStart = before.lastIndexOf("\n") + 1;

  return {
    line: before.split("\n").length,
    column: diagnostic.start - lineStart + 1,
    severity: diagnostic.severity,
    message: diagnostic.message,
    code: diagnostic.code
  };
}
