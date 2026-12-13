// Import Internal Dependencies
import { GameExport } from "#src/game/node/GameExport.ts";
import type { PhysicsEngine } from "#src/project/ProjectSections.ts";
import {
  GAME_ACCESS,
  MOON_SETTINGS,
  type GameProject
} from "./gameProject.ts";

export const BUILT_PLAY_PAGE = [
  "<html><head>",
  "<script type=\"importmap\">{\"imports\":{\"three\":\"../assets/three.js\"}}</script>",
  "<script type=\"module\" crossorigin src=\"../assets/play.js\"></script>",
  "<link rel=\"stylesheet\" href=\"../assets/play.css\">",
  "</head><body></body></html>"
].join("\n");

export function gameExport(
  project: GameProject,
  start: string | null,
  page = BUILT_PLAY_PAGE,
  engines: PhysicsEngine[] = []
): GameExport {
  return new GameExport({
    project: {
      access: GAME_ACCESS,
      game: { start },
      name: "Quest",
      ...MOON_SETTINGS
    },
    backend: project.backend,
    player: {
      bundle: (kept) => {
        engines.push(...kept);

        return Promise.resolve({
          page,
          files: new Map([
            ["assets/play.js", new TextEncoder().encode("play()")]
          ])
        });
      }
    }
  });
}
