// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  followingPlayer,
  OTHER_SOUND
} from "../helpers/listeners.ts";

describe("LiveSettings", () => {
  test("previews and saves a change only with \"settings\"", async() => {
    const { document, access, settings } = await followingPlayer();

    access.viewOnly();
    settings.preview({ volume: 0.25 });
    assert.equal(settings.current.volume, 1);
    settings.commit({ volume: 0.25 });
    assert.equal(document.settings.volume, 1);
    assert.equal(settings.current.volume, 1);

    access.grant("settings");
    settings.commit({ volume: 0.25 });
    assert.equal(document.settings.volume, 0.25);
  });

  test("drops a running preview when \"settings\" is lost or another sound loads", async() => {
    const { document, access, settings } = await followingPlayer();

    settings.preview({ volume: 0.25, spatial: { refDistance: 3 } });
    settings.preview({ spatial: { rolloffFactor: 4 } });
    assert.equal(settings.current.volume, 0.25);
    assert.equal(settings.current.spatial.refDistance, 3);
    document.load(OTHER_SOUND);
    assert.equal(settings.current.volume, 1);

    settings.preview({ volume: 0.25 });
    access.viewOnly();
    assert.equal(settings.current.volume, 1);
  });
});
