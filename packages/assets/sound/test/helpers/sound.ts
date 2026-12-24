// Import Third-party Dependencies
import {
  ALL_FORMATS,
  BufferSource,
  Input
} from "mediabunny";

// Import Internal Dependencies
import {
  oggContentFromAudio,
  pcm16WaveFile
} from "#src/index.ts";

export function sineWaveFile(
  sampleRate: number,
  channels: number
): Uint8Array {
  return pcm16WaveFile({
    sampleRate,
    channels,
    frames: sampleRate,
    sample: (frame) => Math.sin(frame / sampleRate * 2 * Math.PI * 440) * 0.37
  });
}

export async function describeAudio(
  content: Uint8Array
) {
  using input = new Input({
    source: new BufferSource(content),
    formats: ALL_FORMATS
  });
  const track = await input.getPrimaryAudioTrack();

  return {
    codec: track?.codec,
    channels: track?.numberOfChannels,
    duration: await input.computeDuration()
  };
}

export const SINE_OGG = await oggContentFromAudio(sineWaveFile(48_000, 1));
