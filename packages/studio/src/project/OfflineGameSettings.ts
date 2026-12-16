// Import Third-party Dependencies
import * as z from "zod";
import {
  DEFAULT_PROJECT_SECTIONS,
  gameSectionSchema,
  layersSectionSchema,
  loopSectionSchema,
  physicsSectionSchema,
  voxelsSectionSchema,
  type GameSection,
  type GameSettings,
  type LayersSection,
  type LoopSection,
  type PhysicsSection,
  type VoxelsSection
} from "@jolly-pixel/server";

// Import Internal Dependencies
import {
  GAME_CHANGE,
  LAYERS_CHANGE,
  VOXELS_CHANGE,
  type SharedSections
} from "./StudioProjectSettings.ts";
import { LiveSection } from "./LiveSection.ts";

// CONSTANTS
export const OFFLINE_GAME_CHANGE = "offline-game-change";
const kStoragePrefix = "jolly-pixel:offline-game:";
const kSectionsSchema = z.object({
  game: gameSectionSchema.catch(DEFAULT_PROJECT_SECTIONS.game),
  physics: physicsSectionSchema.catch(DEFAULT_PROJECT_SECTIONS.physics),
  loop: loopSectionSchema.catch(DEFAULT_PROJECT_SECTIONS.loop),
  layers: layersSectionSchema.catch(DEFAULT_PROJECT_SECTIONS.layers),
  voxels: voxelsSectionSchema.catch(DEFAULT_PROJECT_SECTIONS.voxels)
});

export interface OfflineGameSections extends GameSettings {
  readonly game: GameSection;
}

interface StoredOfflineSettings extends OfflineGameSections {
  readonly layers: LayersSection;
}

export class OfflineGameSettings extends EventTarget implements SharedSections {
  readonly name: string;

  #key: string;
  #sections: StoredOfflineSettings;
  #layers: LiveSection<LayersSection>;
  #voxels: LiveSection<VoxelsSection>;

  constructor(
    name: string
  ) {
    super();
    this.name = name;
    this.#key = `${kStoragePrefix}${name}`;
    this.#sections = this.#read();
    this.#layers = new LiveSection(this, LAYERS_CHANGE, this.#sections.layers);
    this.#voxels = new LiveSection(this, VOXELS_CHANGE, this.#sections.voxels);
    globalThis.window?.addEventListener("storage", (event) => {
      if (event.key === this.#key) {
        this.#apply(this.#read());
      }
    });
  }

  get game(): GameSection {
    return this.#sections.game;
  }

  get physics(): PhysicsSection {
    return this.#sections.physics;
  }

  get loop(): LoopSection {
    return this.#sections.loop;
  }

  get layers(): LayersSection {
    return this.#layers.value;
  }

  get voxels(): VoxelsSection {
    return this.#voxels.value;
  }

  update(
    sections: Partial<StoredOfflineSettings>
  ): void {
    const next = {
      ...this.#sections,
      ...sections
    };
    try {
      window.localStorage.setItem(this.#key, JSON.stringify(next));
    }
    catch {
    }
    this.#apply(next);
  }

  #apply(
    sections: StoredOfflineSettings
  ): void {
    const started = sections.game.start !== this.#sections.game.start;
    this.#sections = sections;
    if (started) {
      this.dispatchEvent(new Event(GAME_CHANGE));
    }
    this.#layers.replace(sections.layers);
    this.#voxels.replace(sections.voxels);
    this.dispatchEvent(new Event(OFFLINE_GAME_CHANGE));
  }

  #read(): StoredOfflineSettings {
    return kSectionsSchema.parse(parseJson(readStorage(this.#key)) ?? {});
  }
}

function readStorage(
  key: string
): string | null {
  try {
    return window.localStorage.getItem(key);
  }
  catch {
    return null;
  }
}

function parseJson(
  text: string | null
): unknown {
  if (text === null) {
    return null;
  }

  try {
    return JSON.parse(text);
  }
  catch {
    return null;
  }
}
