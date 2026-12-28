// Import Third-party Dependencies
import { decodeBase64 } from "@jolly-pixel/utils";

// Import Internal Dependencies
import type { PlayFrame } from "../../window/protocol.ts";
import type { StackFrame } from "./StackFrames.ts";

// CONSTANTS
const kModuleExtension = ".js";
const kInlineSourceMap = "//# sourceMappingURL=data:application/json;base64,";

type SourcePosition = Pick<PlayFrame, "line" | "column">;
type PositionMap = (position: SourcePosition) => SourcePosition;

export interface ScriptSourcesOptions {
  /**
   * Where the game's script modules are served, ending with a slash.
   */
  modules: URL;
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
  #modules: URL;
  #scriptId: ScriptSourcesOptions["scriptId"];
  #fetch: NonNullable<ScriptSourcesOptions["fetch"]>;
  #maps = new Map<string, Promise<PositionMap | null>>();

  constructor(
    options: ScriptSourcesOptions
  ) {
    this.#modules = new URL(options.modules);
    this.#scriptId = options.scriptId;
    this.#fetch = options.fetch ?? ((url) => fetch(url));
  }

  async resolve(
    frame: StackFrame
  ): Promise<PlayFrame> {
    const path = this.#scriptPath(frame.url);
    const script = path === null ? undefined : this.#scriptId(path);
    const generated = {
      line: frame.line,
      column: frame.column
    };
    if (path === null || script === undefined) {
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

  #scriptPath(
    url: string
  ): string | null {
    const { origin, pathname } = new URL(url);
    const modules = this.#modules.pathname;
    if (
      origin !== this.#modules.origin ||
      !pathname.startsWith(modules) ||
      !pathname.endsWith(kModuleExtension)
    ) {
      return null;
    }

    try {
      return decodeURIComponent(
        pathname.slice(modules.length, -kModuleExtension.length)
      );
    }
    catch {
      return null;
    }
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
