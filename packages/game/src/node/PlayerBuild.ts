// Import Node.js Dependencies
import path from "node:path";

// Import Third-party Dependencies
import type {
  PluginOption,
  Rolldown
} from "vite";

// Import Internal Dependencies
import type { GamePlayer } from "../export/GamePlayer.ts";
import {
  PlayerBundle,
  type PhysicsFiles
} from "../export/PlayerBundle.ts";
import { importedPhysics } from "../manifest/PhysicsImports.ts";
import { PlayerPage } from "../play/PlayerPage.ts";
import { PLAYER_PAGE_FILE } from "../play/playPage.ts";
import {
  OnDemandBuild,
  PRODUCTION_BUILD,
  type BuildOutput
} from "./OnDemandBuild.ts";
import { playerModules } from "./playerModules.ts";
import { PLAYER_ROOT } from "./playerSources.ts";

export interface PlayerBuildOptions {
  /**
   * The folder holding the player's `index.html` and `src/player/`.
   * @default this package
   */
  root?: string;
  /**
   * The plugins the player's imports need, such as the runtime
   * contributions.
   * @default []
   */
  plugins?: PluginOption[];
}

export class PlayerBuild implements GamePlayer {
  #build: OnDemandBuild<PlayerBundle>;

  constructor(
    options: PlayerBuildOptions = {}
  ) {
    const { root = PLAYER_ROOT, plugins = [] } = options;
    const page = path.join(root, PLAYER_PAGE_FILE);
    this.#build = new OnDemandBuild({
      config: {
        ...PRODUCTION_BUILD,
        define: {
          ...PRODUCTION_BUILD.define,
          "import.meta.env.JOLLY_EXPORT": "true"
        },
        root,
        base: "./",
        plugins: [
          playerModules({
            root,
            page: PLAYER_PAGE_FILE
          }),
          ...plugins
        ],
        build: {
          rolldownOptions: {
            input: page
          }
        }
      },
      read: playerBundle,
      sources: [page]
    });
  }

  bundle(): Promise<PlayerBundle> {
    return this.#build.result();
  }
}

function playerBundle(
  output: BuildOutput
): PlayerBundle {
  const files = new Map(output.map(
    (file) => [file.fileName, fileBytes(file)]
  ));
  const html = files.get(PLAYER_PAGE_FILE);
  if (html === undefined) {
    throw new TypeError(`the player build emitted no ${PLAYER_PAGE_FILE}`);
  }
  files.delete(PLAYER_PAGE_FILE);
  const page = new TextDecoder().decode(html);

  return new PlayerBundle({
    page,
    files,
    physics: physicsFiles(output, page)
  });
}

function physicsFiles(
  output: BuildOutput,
  page: string
): PhysicsFiles {
  const chunks = new Map(output.flatMap(
    (file) => (file.type === "chunk" ? [[file.fileName, file] as const] : [])
  ));
  const engines = new Map(
    Object.entries(PlayerPage.parse(page).imports).flatMap(
      ([specifier, url]) => {
        const engine = importedPhysics(specifier);

        return engine === null ?
          [] :
          [[path.posix.normalize(url), engine] as const];
      }
    )
  );
  const shared = loadedFiles(
    chunks,
    Array.from(chunks.values())
      .filter(({ isEntry, fileName }) => isEntry && !engines.has(fileName))
      .map(({ fileName }) => fileName)
  );

  return Object.fromEntries(Array.from(engines, ([entry, engine]) => [
    engine,
    Array.from(loadedFiles(chunks, [entry])).filter((file) => !shared.has(file))
  ]));
}

function loadedFiles(
  chunks: ReadonlyMap<string, Rolldown.OutputChunk>,
  entries: Iterable<string>
): Set<string> {
  const files = new Set(entries);
  for (const file of files) {
    const chunk = chunks.get(file);
    if (chunk === undefined) {
      continue;
    }

    for (const loaded of [
      ...chunk.imports,
      ...chunk.dynamicImports,
      ...chunk.viteMetadata?.importedCss ?? [],
      ...chunk.viteMetadata?.importedAssets ?? []
    ]) {
      files.add(loaded);
    }
  }

  return files;
}

function fileBytes(
  file: Rolldown.OutputChunk | Rolldown.OutputAsset
): Uint8Array {
  const content = file.type === "chunk" ? file.code : file.source;

  return typeof content === "string" ?
    new TextEncoder().encode(content) :
    content;
}
