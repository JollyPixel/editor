// Import Internal Dependencies
import { GAME_MODULES_DIR } from "../routes/gameRoutes.ts";

// CONSTANTS
const kModuleExtension = ".js";
const kUrlDelimiters = /[%?#]/g;

export class GameModule {
  static parse(
    path: string
  ): GameModule | null {
    return path.endsWith(kModuleExtension) ?
      new GameModule(path.slice(0, -kModuleExtension.length)) :
      null;
  }

  static fromUrl(
    url: string,
    game: URL
  ): GameModule | null {
    const { origin, pathname } = new URL(url);
    const modules = new URL(`${GAME_MODULES_DIR}/`, game);
    if (
      origin !== modules.origin ||
      !pathname.startsWith(modules.pathname)
    ) {
      return null;
    }

    try {
      return GameModule.parse(
        decodeURIComponent(pathname.slice(modules.pathname.length))
      );
    }
    catch {
      return null;
    }
  }

  readonly script: string;

  #file: string;

  constructor(
    script: string
  ) {
    this.script = script;
    this.#file = `${script}${kModuleExtension}`;
  }

  get file(): string {
    return `${GAME_MODULES_DIR}/${this.#file}`;
  }

  url(
    revision: string
  ): string {
    return `${moduleUrl(this.#file)}?revision=${encodeURIComponent(revision)}`;
  }
}

export function moduleUrl(
  path: string
): string {
  const escaped = path.replaceAll(
    kUrlDelimiters,
    (delimiter) => encodeURIComponent(delimiter)
  );

  return `${GAME_MODULES_DIR}/${escaped}`;
}
