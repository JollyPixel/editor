// Import Third-party Dependencies
import {
  AssetType,
  type AssetLoader,
  type AssetRecord
} from "@jolly-pixel/asset";
import * as THREE from "three/webgpu";
import { Systems } from "@jolly-pixel/ecs";

// Import Internal Dependencies
import { Sound } from "../../audio/Sound.ts";

export const SoundAssetType = new AssetType<Sound>("sound");

export class SoundAssetLoader implements AssetLoader<Sound> {
  #manager: THREE.LoadingManager;

  constructor(
    manager: THREE.LoadingManager
  ) {
    this.#manager = manager;
  }

  async load(
    record: AssetRecord
  ): Promise<Sound> {
    const content = await new THREE.FileLoader(this.#manager)
      .setResponseType("arraybuffer")
      .loadAsync(record.path.toString());
    if (!(content instanceof ArrayBuffer)) {
      throw new TypeError(`Sound "${record.path}" did not load as bytes.`);
    }

    const settings = Systems.readSoundSettings(
      Systems.OggHeader.parse(new Uint8Array(content))
    );
    const context: unknown = THREE.AudioContext.getContext();
    const buffer = await (context as BaseAudioContext).decodeAudioData(content);

    return new Sound(buffer, settings);
  }
}
