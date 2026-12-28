// Import Third-party Dependencies
import { decodeBase64 } from "@jolly-pixel/utils";

// Import Internal Dependencies
import { GameModule } from "../../manifest/GameModule.ts";
import type { PlayFrame } from "../../window/protocol.ts";
import type { StackFrame } from "./StackFrames.ts";

// CONSTANTS
const kInlineSourceMap = "//# sourceMappingURL=data:application/json;base64,";

type SourcePosition = Pick<PlayFrame, "line" | "column">;
type PositionMap = (position: SourcePosition) => SourcePosition;

export interface ScriptSourcesOptions {
  /**
   * Base URL of the game, with a trailing slash.
   */
  game: URL;
  /**
   * The asset id of the script at a project path.
   */
  scriptId: (path: string) => string | undefined;
  /**
   * @default globalThis.fetch
   */
  fetch?: (url: string) => Promise<Response>;
}

export class ScriptSources {
  #game: URL;
  #scriptId: ScriptSourcesOptions["scriptId"];
  #fetch: NonNullable<ScriptSourcesOptions["fetch"]>;
  #maps = new Map<string, Promise<PositionMap | null>>();

  constructor(
    options: ScriptSourcesOptions
  ) {
    this.#game = new URL(options.game);
    this.#scriptId = options.scriptId;
    this.#fetch = options.fetch ?? ((url) => fetch(url));
  }

  async resolve(
    frame: StackFrame
  ): Promise<PlayFrame> {
    const path = GameModule.fromUrl(frame.url, this.#game)?.script;
    const script = path === undefined ? undefined : this.#scriptId(path);
    const generated = {
      line: frame.line,
      column: frame.column
    };
    if (path === undefined || script === undefined) {
      return {
        call: frame.call,
        file: frame.url,
        ...generated,
        script: null
      };
    }

    const map = await this.#map(frame.url);

    return {
      call: frame.call,
      file: path,
      ...map?.(generated) ?? generated,
      script
    };
  }

  #map(
    url: string
  ): Promise<PositionMap | null> {
    let map = this.#maps.get(url);
    if (map === undefined) {
      map = this.#load(url).catch(() => null);
      this.#maps.set(url, map);
    }

    return map;
  }

  async #load(
    url: string
  ): Promise<PositionMap | null> {
    const response = await this.#fetch(url);
    if (!response.ok) {
      return null;
    }

    const source = await response.text();
    const start = source.lastIndexOf(kInlineSourceMap);
    const bytes = start === -1 ?
      null :
      decodeBase64(source.slice(start + kInlineSourceMap.length).trim());
    if (bytes === null) {
      return null;
    }

    const { TraceMap, originalPositionFor } = await import("@jridgewell/trace-mapping");
    const map = new TraceMap(new TextDecoder().decode(bytes));

    return (position) => {
      const original = originalPositionFor(map, {
        line: position.line,
        column: position.column - 1
      });

      return original.line === null ?
        position :
        {
          line: original.line,
          column: original.column + 1
        };
    };
  }
}
