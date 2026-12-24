// Import Third-party Dependencies
import type { GameSection } from "@jolly-pixel/server";

// Import Internal Dependencies
import {
  PlayLog,
  type PlayLogRow
} from "../../src/play/PlayLog.ts";
import {
  StudioPlay,
  type StudioPlayOptions
} from "../../src/play/StudioPlay.ts";
import { record } from "./assets.ts";

// CONSTANTS
const kRecords = new Map([
  record("arena", "scene", "levels/arena.scene.json"),
  record("menu", "scene", "menu.scene.json"),
  record("grass", "texture", "grass.png")
].map((asset) => [asset.id, asset]));

export class FakeProject extends EventTarget {
  game: GameSection;

  constructor(
    start: string | null
  ) {
    super();
    this.game = { start };
  }
}

export interface PlayProbe extends Disposable {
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
  const {
    start = "arena",
    active = null,
    open = () => null,
    ...rest
  } = options;
  const opened: string[] = [];
  const project = new FakeProject(start);
  const play = new StudioPlay({
    catalog: {
      record: (id) => kRecords.get(id)
    },
    project,
    activeAsset: () => active,
    log: new PlayLog(),
    baseUrl: "http://localhost/studio/",
    ...rest,
    open: (url, target) => {
      opened.push(`${target} ${url.pathname}${url.search}`);

      return open(url, target);
    }
  });

  return {
    play,
    project,
    opened,
    [Symbol.dispose]: () => play.dispose()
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
  data: unknown,
  source: MessageEventSource | null = window,
  origin = location.origin
): void {
  window.dispatchEvent(new MessageEvent("message", {
    data,
    origin,
    source
  }));
}

export function describeRow(
  row: PlayLogRow
): string {
  return row.kind === "run" ?
    `run ${row.scene}` :
    `${row.entry.level} ${row.entry.message} ×${row.count}`;
}
