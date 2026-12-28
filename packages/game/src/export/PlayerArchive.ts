// Import Third-party Dependencies
import {
  strFromU8,
  strToU8,
  unzipSync,
  zipSync
} from "fflate";
import * as z from "zod";

// Import Internal Dependencies
import { GamePlayerError } from "../errors/GamePlayerError.ts";
import {
  PLAYER_PAGE_FILE,
  PLAY_PAGE_DIR
} from "../play/playPage.ts";
import { PlayerBundle } from "./PlayerBundle.ts";

// CONSTANTS
export const PLAYER_ARCHIVE_PATH = `${PLAY_PAGE_DIR}/player.zip`;
const kPhysicsFile = "physics.json";
const kPhysicsSchema = z.record(z.string(), z.array(z.string()));

export function zipPlayer(
  bundle: PlayerBundle
): Uint8Array {
  return zipSync({
    ...Object.fromEntries(bundle.files),
    [PLAYER_PAGE_FILE]: strToU8(bundle.page),
    [kPhysicsFile]: strToU8(JSON.stringify(bundle.physics))
  });
}

export function unzipPlayer(
  bytes: Uint8Array
): PlayerBundle {
  const {
    [PLAYER_PAGE_FILE]: page,
    [kPhysicsFile]: physics,
    ...files
  } = unzipSync(bytes);
  if (page === undefined || physics === undefined) {
    throw new GamePlayerError(
      `the player archive has no ${page === undefined ? PLAYER_PAGE_FILE : kPhysicsFile}`
    );
  }

  return new PlayerBundle({
    page: strFromU8(page),
    files: Object.entries(files),
    physics: kPhysicsSchema.parse(JSON.parse(strFromU8(physics)))
  });
}
