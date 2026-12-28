// Import Internal Dependencies
import { importedPhysics } from "../manifest/PhysicsImports.ts";
import { PlayerPage } from "../play/PlayerPage.ts";
import type { PhysicsEngine } from "../settings/GameSettings.ts";

export interface PlayerBundleOptions {
  /**
   * The player's `index.html`, which loads its files from `./`.
   */
  page: string;
  /**
   * Every file the page may load, by path from the page.
   */
  files: Iterable<readonly [path: string, bytes: Uint8Array]>;
  /**
   * The files each physics engine loads and the rest of the player does
   * not, by engine. Engines may share some.
   * @default {}
   */
  physics?: PhysicsFiles;
}

export type PhysicsFiles = Readonly<Record<PhysicsEngine, readonly string[]>>;

export class PlayerBundle {
  readonly page: string;
  readonly files: ReadonlyMap<string, Uint8Array>;
  readonly physics: PhysicsFiles;

  constructor(
    options: PlayerBundleOptions
  ) {
    this.page = options.page;
    this.files = new Map(options.files);
    this.physics = { ...options.physics };
  }

  withPhysics(
    engine: PhysicsEngine
  ): PlayerBundle {
    const kept = new Set(this.physics[engine]);
    const dropped = new Set(
      Object.values(this.physics).flat().filter((path) => !kept.has(path))
    );

    return new PlayerBundle({
      page: PlayerPage.parse(this.page).filterImports((specifier) => {
        const imported = importedPhysics(specifier);

        return imported === null || imported === engine;
      }).toString(),
      files: Array.from(this.files).filter(([path]) => !dropped.has(path)),
      physics: Object.fromEntries(
        Object.entries(this.physics).filter(([name]) => name === engine)
      )
    });
  }

  withFile(
    path: string,
    bytes: Uint8Array
  ): PlayerBundle {
    return new PlayerBundle({
      page: this.page,
      files: [...this.files, [path, bytes]],
      physics: this.physics
    });
  }
}
