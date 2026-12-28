// Import Third-party Dependencies
import {
  GAME_ROUTES,
  type GameExportAssets
} from "@jolly-pixel/game";
import {
  PROJECT_ROUTES,
  type ApiRoute
} from "@jolly-pixel/server";

// Import Internal Dependencies
import {
  ApiEndpoint,
  type ApiEndpointOptions,
  type ApiRequest
} from "../api/ApiEndpoint.ts";
import type { FileDownload } from "../browser/FileDownload.ts";
import {
  PROJECT_DOWNLOAD_LABELS,
  readDownload,
  type DownloadLabels
} from "./readDownload.ts";

// CONSTANTS
const kProjectDownload: ArchiveDownload = {
  ...PROJECT_DOWNLOAD_LABELS,
  route: PROJECT_ROUTES.archive
};
const kGameDownload: ArchiveDownload = {
  route: GAME_ROUTES.export,
  fallbackFileName: "game.zip",
  stopped: "The export stopped before its end, most likely on an asset " +
    "that fails to build: Play the game to see which one."
};

interface ArchiveDownload extends DownloadLabels {
  readonly route: ApiRoute;
}

export class ProjectArchiveClient {
  #project: ApiEndpoint;
  #game: ApiEndpoint;

  constructor(
    project: ApiEndpointOptions,
    game: ApiEndpointOptions
  ) {
    this.#project = new ApiEndpoint(project);
    this.#game = new ApiEndpoint(game);
  }

  download(): Promise<FileDownload> {
    return this.#download(this.#project, kProjectDownload);
  }

  downloadGame(
    assets: GameExportAssets
  ): Promise<FileDownload> {
    return this.#download(this.#game, kGameDownload, {
      query: { assets }
    });
  }

  async #download(
    endpoint: ApiEndpoint,
    download: ArchiveDownload,
    request: ApiRequest = {}
  ): Promise<FileDownload> {
    return readDownload(
      await endpoint.send(download.route, request),
      download
    );
  }
}
