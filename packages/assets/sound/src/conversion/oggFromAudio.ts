// Import Third-party Dependencies
import { InvalidAssetFileError } from "@jolly-pixel/asset-server";

// Import Internal Dependencies
import { registerOpusEncoder } from "#opus-encoder";
import { SOUND_KIND } from "../asset/sound.ts";
import { OpusEncoderUnavailableError } from "./errors/OpusEncoderUnavailableError.ts";

export async function oggContentFromAudio(
  content: Uint8Array
): Promise<Uint8Array> {
  const [{
    ALL_FORMATS,
    BufferSource,
    BufferTarget,
    Conversion,
    Input,
    OggOutputFormat,
    Output,
    QUALITY_MEDIUM
  }] = await Promise.all([
    import("mediabunny"),
    registerOpusEncoder().catch((error: unknown) => {
      throw new OpusEncoderUnavailableError({ cause: error });
    })
  ]);

  using input = new Input({
    source: new BufferSource(content),
    formats: ALL_FORMATS
  });
  try {
    await input.getTracks();
  }
  catch (error) {
    throw new InvalidAssetFileError(
      SOUND_KIND,
      "content is not a supported audio file",
      { cause: error }
    );
  }

  const target = new BufferTarget();
  const output = new Output({
    format: new OggOutputFormat(),
    target
  });
  const conversion = await Conversion.init({
    input,
    output,
    tracks: "primary",
    video: {
      discard: true
    },
    audio: {
      codec: "opus",
      quality: QUALITY_MEDIUM
    }
  });

  if (!conversion.isValid) {
    const encodable = conversion.discardedTracks.every(
      ({ reason }) => reason !== "no_encodable_target_codec"
    );
    if (!encodable) {
      throw new OpusEncoderUnavailableError();
    }

    throw new InvalidAssetFileError(
      SOUND_KIND,
      "content has no audio track that can be decoded"
    );
  }

  await conversion.execute();
  if (target.buffer === null) {
    throw new Error("The Ogg conversion finished without an output buffer.");
  }

  if (target.buffer.byteLength === 0) {
    throw new InvalidAssetFileError(
      SOUND_KIND,
      "content has no audio samples"
    );
  }

  return new Uint8Array(target.buffer);
}
