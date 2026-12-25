// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { CATALOG_REPLACE } from "@jolly-pixel/asset-server/client";
import { SoundDocument } from "@jolly-pixel/asset.sound/client";
import { Emitter } from "@openally/emitt";

// Import Internal Dependencies
import {
  SoundFile,
  type SoundFileCatalog
} from "#src/panes/sound/SoundFile.ts";
import { SoundFileError } from "#src/panes/sound/errors/SoundFileError.ts";

// CONSTANTS
const kAssetId = "sound-1";
const kOggBytes = new Uint8Array([0x4F, 0x67, 0x67, 0x53]);

class FakeCatalog extends Emitter<{ rights: () => void; }> implements SoundFileCatalog {
  readonly calls: unknown[][] = [];
  replaced = true;
  event: string | null = null;

  can(
    event: string
  ): boolean {
    this.event = event;

    return true;
  }

  record(
    id: string
  ) {
    return id === kAssetId ?
      { id, kind: "sound", path: "sounds/door-slam.ogg" } :
      undefined;
  }

  async replace(
    ...call: unknown[]
  ) {
    this.calls.push(call);

    return { replaced: this.replaced };
  }
}

function soundFile(
  assetId = kAssetId
) {
  const catalog = new FakeCatalog();
  const document = new SoundDocument();

  return {
    catalog,
    document,
    file: new SoundFile({ catalog, assetId, document })
  };
}

describe("SoundFile", () => {
  test("replaces the sound, naming the format to convert, and reports whether it changed", async() => {
    const { catalog, file } = soundFile();
    const bytes = new Uint8Array([1, 2, 3]);

    for (const [name, from] of [
      ["take-2.ogg", undefined],
      ["take-2.wav", ".wav"],
      ["TAKE-2.MP3", ".mp3"]
    ] as const) {
      assert.equal(await file.replace(new File([bytes], name)), true);
      assert.deepEqual(catalog.calls.pop(), [kAssetId, bytes, { from }], name);
    }

    catalog.replaced = false;
    assert.equal(await file.replace(new File([bytes], "same.ogg")), false);
  });

  test("rejects a file it cannot read or over 10 MB before sending it", async() => {
    const { catalog, file } = soundFile();
    const limit = 10 * 1024 * 1024;

    for (const [name, size, message] of [
      ["cover.png", 4, "\"cover.png\" is not a sound file."],
      ["ambience.wav", limit + 1, "\"ambience.wav\" is larger than 10 MB."]
    ] as const) {
      await assert.rejects(
        file.replace(new File([new Uint8Array(size)], name)),
        new SoundFileError(message)
      );
    }
    assert.deepEqual(catalog.calls, []);
    assert.equal(await file.replace(new File([new Uint8Array(limit)], "limit.wav")), true);
  });

  test("downloads the stored Ogg bytes named after the asset, and nothing while empty", async() => {
    const { document, file } = soundFile();
    assert.equal(file.empty, true);
    assert.equal(file.download(), null);

    document.load(kOggBytes);
    const download = file.download();
    assert.equal(file.empty, false);
    assert.equal(download?.name, "door-slam.ogg");
    assert.equal(download.blob.type, "audio/ogg");
    assert.deepEqual(new Uint8Array(await download.blob.arrayBuffer()), kOggBytes);

    const unknown = soundFile("sound-2");
    unknown.document.load(kOggBytes);
    assert.equal(unknown.file.download()?.name, "sound.ogg");
  });

  test("reports new content and changed rights until unsubscribed", () => {
    const { catalog, document, file } = soundFile();
    const seen: string[] = [];
    const unsubscribes = [
      file.subscribe(() => seen.push("content")),
      file.subscribeRights(() => seen.push("rights"))
    ];
    assert.equal(file.replaceable, true);
    assert.equal(catalog.event, CATALOG_REPLACE);

    document.load(kOggBytes);
    catalog.emit("rights");
    unsubscribes.forEach((unsubscribe) => unsubscribe());
    document.load(kOggBytes.slice());
    catalog.emit("rights");
    assert.deepEqual(seen, ["content", "rights"]);
  });
});
