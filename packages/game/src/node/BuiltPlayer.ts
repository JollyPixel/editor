// Import Node.js Dependencies
import fs from "node:fs/promises";
import path from "node:path";

// Import Internal Dependencies
import { GamePlayerError } from "../errors/GamePlayerError.ts";
import type {
  GamePlayer,
  PlayerPageSource
} from "../export/GamePlayer.ts";
import {
  PLAYER_ARCHIVE_PATH,
  unzipPlayer
} from "../export/PlayerArchive.ts";
import type { PlayerBundle } from "../export/PlayerBundle.ts";
import { PLAY_PAGE_PATH } from "../play/playPage.ts";

export class BuiltPlayer implements GamePlayer, PlayerPageSource {
  #directory: string;

  constructor(
    directory: string
  ) {
    this.#directory = directory;
  }

  html(): Promise<string> {
    return fs.readFile(path.join(this.#directory, PLAY_PAGE_PATH), "utf8");
  }

  async bundle(): Promise<PlayerBundle> {
    let bytes: Uint8Array;
    try {
      bytes = await fs.readFile(
        path.join(this.#directory, PLAYER_ARCHIVE_PATH)
      );
    }
    catch (error) {
      throw new GamePlayerError(
        "the game player is not built: build the studio before exporting",
        { cause: error }
      );
    }

    return unzipPlayer(bytes);
  }
}
