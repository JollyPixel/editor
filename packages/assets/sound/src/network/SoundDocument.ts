// Import Third-party Dependencies
import type { AssetRoomNotice } from "@jolly-pixel/asset-server";
import { resolveBinarySnapshot } from "@jolly-pixel/asset-server/client";
import { CommandDocument } from "@jolly-pixel/history";
import {
  commandDocumentKind,
  type CommandDocumentKind
} from "@jolly-pixel/network/client";

// Import Internal Dependencies
import { SOUND_KIND } from "../asset/sound.ts";
import {
  changedSettings,
  SoundState
} from "../model/SoundState.ts";
import type {
  SoundCommand,
  SoundSettings,
  SoundSettingsChange
} from "./types.ts";

export interface SoundImage {
  readonly before: SoundSettingsChange;
}

export class SoundDocument extends CommandDocument<
  SoundCommand,
  Uint8Array,
  SoundImage
> {
  readonly #state: SoundState;

  constructor() {
    const state = new SoundState();
    super({
      accepts: () => state.editable,
      placeable: (command) => command,
      apply: (command) => state.applyCommand(command),
      load: (bytes) => state.load(bytes),
      captureImage: (command) => {
        return {
          before: state.current(command.set)
        };
      },
      invert: (command) => [{
        action: "sound-settings-changed",
        set: state.current(command.set)
      }],
      restored: (images) => state.bytesWith(images.reduceRight<SoundSettings>(
        (settings, { before }) => {
          return {
            ...settings,
            ...before
          };
        },
        state.settings
      ))
    });
    this.#state = state;
  }

  get bytes(): Uint8Array | null {
    return this.#state.empty ? null : this.#state.bytes;
  }

  get settings(): Readonly<SoundSettings> {
    return this.#state.settings;
  }

  change(
    change: SoundSettingsChange
  ): boolean {
    return this.commit({
      action: "sound-settings-changed",
      set: change
    });
  }
}

export type SoundDocumentKind = CommandDocumentKind<
  typeof SOUND_KIND,
  SoundDocument,
  AssetRoomNotice
>;

export function soundDocumentKind(): SoundDocumentKind {
  return commandDocumentKind({
    kind: SOUND_KIND,
    createDocument: () => new SoundDocument(),
    keys: (command) => changedSettings(command.set),
    resolveSnapshot: resolveBinarySnapshot
  });
}
