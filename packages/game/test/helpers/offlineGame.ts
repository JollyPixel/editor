// Import Internal Dependencies
import { PlayerBundle } from "#src/export/PlayerBundle.ts";
import { OfflinePlayClient } from "#src/offline/OfflinePlayClient.ts";
import { OfflinePlayHost } from "#src/offline/OfflinePlayHost.ts";
import type { GameSection } from "#src/settings/GameSettings.ts";
import { GameProject } from "./gameProject.ts";
import { MOON_SETTINGS } from "./gameSettings.ts";

let sessions = 0;

export async function builtPlayer(): Promise<PlayerBundle> {
  return new PlayerBundle({
    page: "<script type=\"module\" src=\"./assets/play.js\"></script>",
    files: [
      ["assets/play.js", new TextEncoder().encode("play()")]
    ]
  });
}

export async function offlineGame(
  player: () => Promise<PlayerBundle> = builtPlayer
) {
  const offline = `offline-play-${++sessions}`;
  const project = await GameProject.open();
  const { backend } = project;
  const game: GameSection = { start: null };
  const stop = new OfflinePlayHost({
    backend,
    settings: { game, ...MOON_SETTINGS },
    page: async() => "<html><head></head><body></body></html>",
    player
  }).serve(offline);
  const client = new OfflinePlayClient(offline);

  return {
    offline,
    game,
    stop,
    request: (path: string) => client.request(path),
    create: (path: string, content?: string) => project.create(path, content),
    async [Symbol.asyncDispose]() {
      client.close();
      stop();
      await project[Symbol.asyncDispose]();
    }
  };
}
