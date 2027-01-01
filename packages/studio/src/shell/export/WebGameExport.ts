// Import Third-party Dependencies
import type { AssetRecordData } from "@jolly-pixel/asset";

// Import Internal Dependencies
import type { StudioSignedIn } from "../../accounts/StudioSignedIn.ts";
import type { FileDownload } from "../../browser/FileDownload.ts";
import { GAME_SECTION } from "../settings/SettingsSections.ts";
import type {
  ExportBlocker,
  ExportRequest,
  ExportTarget
} from "./ExportTarget.ts";

// CONSTANTS
const kNoDefaultScene: ExportBlocker = {
  reason: "Set a default scene to export the game.",
  settingsSection: GAME_SECTION
};

export class WebGameExport implements ExportTarget {
  readonly name = "web";
  readonly label = "web game";
  readonly summary = "A game that runs from any static web server, " +
    "not from file://.";
  readonly prunesAssets = true;

  #user: Pick<StudioSignedIn, "exportGame">;

  constructor(
    user: Pick<StudioSignedIn, "exportGame">
  ) {
    this.#user = user;
  }

  blocker(
    defaultScene: AssetRecordData | null
  ): ExportBlocker | null {
    return defaultScene === null ? kNoDefaultScene : null;
  }

  download(
    request: ExportRequest
  ): Promise<FileDownload> {
    return this.#user.exportGame(request.assets);
  }
}
