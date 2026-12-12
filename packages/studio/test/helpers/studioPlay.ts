// Import Third-party Dependencies
import type { AssetRecordData } from "@jolly-pixel/asset";
import type { GameSection } from "@jolly-pixel/server";

// Import Internal Dependencies
import {
  StudioPlay,
  type StudioPlayOptions
} from "../../src/play/StudioPlay.ts";
import {
  PlayLog,
  type PlayLogRow
} from "../../src/play/PlayLog.ts";

// CONSTANTS
const kRecords = new Map<string, AssetRecordData>([
  ["arena", { id: "arena", kind: "scene", path: "levels/arena.scene.json" }],
  ["menu", { id: "menu", kind: "scene", path: "menu.scene.json" }],
  ["grass", { id: "grass", kind: "texture", path: "grass.png" }]
]);

export class FakeProject extends EventTarget {
  game: GameSection;

  constructor(
    start: string | null
  ) {
    super();
    this.game = { start };
  }
}

export interface PlayProbe {
  readonly play: StudioPlay;
  readonly project: FakeProject;
  readonly opened: string[];
}

export function studioPlay(
  options: Partial<StudioPlayOptions> & {
    start?: string | null;
    active?: string | null;
  } = {}
): PlayProbe {
  const opened: string[] = [];
  const project = new FakeProject(options.start ?? null);
  const play = new StudioPlay({
    catalog: {
      record: (id) => kRecords.get(id)
    },
    project,
    activeAsset: () => options.active ?? null,
    log: options.log ?? new PlayLog(),
    query: options.query,
    stats: options.stats,
    baseUrl: "http://localhost/studio/",
    open: (url, target) => {
      opened.push(`${target} ${url.href}`);

      return options.open?.(url, target) ?? null;
    }
  });

  return {
    play,
    project,
    opened
  };
}

export function start(
  scene: string
) {
  return {
    type: "jolly-play-start",
    scene,
    time: 0
  };
}

export function logs(
  message: string
) {
  return {
    type: "jolly-play-logs",
    entries: [
      {
        level: "error",
        source: "uncaught",
        namespace: "",
        message,
        time: 0,
        frames: []
      }
    ]
  };
}

export function postFromGame(
  data: unknown
): void {
  window.dispatchEvent(new MessageEvent("message", {
    data,
    source: window
  }));
}

export function describeRow(
  row: PlayLogRow
): string {
  return row.kind === "run" ?
    `run ${row.scene}` :
    `${row.entry.level} ${row.entry.message}`;
}
