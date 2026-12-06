// Import Third-party Dependencies
import type {
  AssetRelay,
  AssetRoomBinding
} from "@jolly-pixel/asset-server";
import type { RoomBroadcast } from "@jolly-pixel/network";
import {
  OXLINT_CONFIG_FILE,
  type LintScriptOptions,
  type ScriptDiagnostic
} from "@jolly-pixel/scripting";

// Import Internal Dependencies
import type { ScriptText } from "../model/ScriptText.ts";
import {
  SCRIPT_LINT,
  type ScriptLintMessage,
  type ScriptLintRequest
} from "./ScriptCommand.schema.ts";
import { textFingerprint } from "./textFingerprint.ts";

export type ScriptLinter = (
  text: string,
  options: LintScriptOptions
) => Promise<ScriptDiagnostic[] | null>;

interface LintedText {
  readonly text: string;
  readonly path: string | undefined;
  readonly config: string | null;
  readonly diagnostics: ScriptDiagnostic[] | null;
}

// CONSTANTS
const kDecoder = new TextDecoder();

export class ScriptLintRelay implements AssetRelay<ScriptLintRequest> {
  #binding: AssetRoomBinding<ScriptText>;
  #lint: ScriptLinter;
  #last: LintedText | null = null;
  #waiting = new Set<string>();
  #draining = false;

  constructor(
    binding: AssetRoomBinding<ScriptText>,
    lint: ScriptLinter
  ) {
    this.#binding = binding;
    this.#lint = lint;
  }

  receive(
    clientId: string,
    _message: ScriptLintRequest,
    room: RoomBroadcast
  ): void {
    this.#waiting.add(clientId);
    if (!this.#draining) {
      this.#draining = true;
      void this.#drain(room);
    }
  }

  leave(
    clientId: string
  ): void {
    this.#waiting.delete(clientId);
  }

  async #drain(
    room: RoomBroadcast
  ): Promise<void> {
    while (this.#waiting.size > 0) {
      const clients = Array.from(this.#waiting);
      this.#waiting.clear();
      try {
        const { text, diagnostics } = await this.#lintCurrent();
        if (diagnostics !== null) {
          const message: ScriptLintMessage = {
            type: SCRIPT_LINT,
            fingerprint: textFingerprint(text),
            diagnostics
          };
          for (const clientId of clients) {
            room.sendTo(clientId, message);
          }
        }
      }
      catch (error) {
        console.error("Script lint failed", error);
      }
    }
    this.#draining = false;
  }

  async #lintCurrent(): Promise<LintedText> {
    const { state, path: assetPath, readFile } = this.#binding;
    const path = assetPath();
    const configFile = await readFile(OXLINT_CONFIG_FILE);
    const config = configFile === null ? null : kDecoder.decode(configFile);
    const { text } = state;
    const last = this.#last;
    if (
      last !== null &&
      last.text === text &&
      last.path === path &&
      last.config === config
    ) {
      return last;
    }

    const linted: LintedText = {
      text,
      path,
      config,
      diagnostics: await this.#lint(text, { path, config })
    };
    this.#last = linted;

    return linted;
  }
}
