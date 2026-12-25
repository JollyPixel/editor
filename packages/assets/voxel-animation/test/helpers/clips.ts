// Import Internal Dependencies
import type {
  AnimationChannel,
  AnimationClipJSON,
  AnimationCommand,
  AnimationInterpolation,
  AnimationKeyJSON
} from "#src/network/types.ts";

export function clip(
  id: string,
  overrides: Partial<AnimationClipJSON> = {}
): AnimationClipJSON {
  return {
    id,
    name: id,
    length: 24000,
    fps: 24,
    loop: true,
    tracks: [],
    ...overrides
  };
}

export function clipAdded(
  id: string,
  overrides: Partial<AnimationClipJSON> = {}
): AnimationCommand {
  return { action: "clip-added", clip: clip(id, overrides) };
}

export function key(
  tick: number,
  x: number,
  interpolation: AnimationInterpolation = "linear"
): AnimationKeyJSON {
  return {
    tick,
    value: { x, y: 0, z: 0 },
    interpolation
  };
}

export function keySet(
  path: string,
  channel: AnimationChannel,
  written: AnimationKeyJSON,
  clipId = "walk"
): AnimationCommand {
  return { action: "key-set", clipId, path, channel, key: written };
}
