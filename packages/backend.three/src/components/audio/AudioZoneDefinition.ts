// Import Third-party Dependencies
import {
  type Actor,
  Systems
} from "@jolly-pixel/ecs";

// Import Internal Dependencies
import { SoundAssetType } from "../../assets/loaders/SoundAssetLoader.ts";
import type { Sound } from "../../audio/Sound.ts";
import { ConfigurableDefinition } from "../ConfigurableDefinition.ts";
import {
  AUDIO_ZONE_DEFAULTS,
  AudioZoneComponent,
  type AudioZoneMode,
  type AudioZoneSettings
} from "./AudioZoneComponent.ts";
import type { AudioZoneShapeKind } from "./AudioZoneShape.ts";

export type AudioZoneAssets = {
  sound: Sound;
};

// CONSTANTS
const kZoneModes: Record<AudioZoneMode, true> = {
  ambient: true,
  trigger: true
};
const kZoneShapes: Record<AudioZoneShapeKind, true> = {
  box: true,
  sphere: true
};

export class AudioZoneDefinition extends ConfigurableDefinition<
  AudioZoneSettings,
  AudioZoneComponent<any>,
  AudioZoneAssets
> {
  readonly type = "AudioZone";
  readonly className = "AudioZoneComponent";
  protected readonly component = AudioZoneComponent;
  readonly assets = {
    sound: SoundAssetType
  };

  parse(
    data: Readonly<Systems.JSONObject>
  ): AudioZoneSettings {
    const fields = new Systems.ComponentData(data);
    const defaults = AUDIO_ZONE_DEFAULTS;
    const size = fields.object("size");

    return {
      mode: fields.choice("mode", kZoneModes, defaults.mode),
      shape: fields.choice("shape", kZoneShapes, defaults.shape),
      size: {
        x: size?.number("x", defaults.size.x) ?? defaults.size.x,
        y: size?.number("y", defaults.size.y) ?? defaults.size.y,
        z: size?.number("z", defaults.size.z) ?? defaults.size.z
      },
      radius: fields.number("radius", defaults.radius),
      falloff: fields.number("falloff", defaults.falloff),
      target: fields.string("target", defaults.target),
      stopOnExit: fields.boolean("stopOnExit", defaults.stopOnExit),
      volume: fields.number("volume", defaults.volume),
      color: fields.color("color", defaults.color)
    };
  }

  create(
    actor: Actor<any>,
    data: AudioZoneSettings,
    context: Systems.ComponentContext<AudioZoneAssets>
  ): AudioZoneComponent<any> {
    const component = actor.addComponentAndGet(AudioZoneComponent, {
      ...data,
      sound: context.assets.resolve("sound")
    });
    component.needUpdate = context.mode === "play";

    return component;
  }

  capture(
    component: AudioZoneComponent<any>
  ): Systems.JSONObject {
    const { size, ...settings } = component.settings;

    return {
      ...settings,
      size: { ...size }
    };
  }
}
