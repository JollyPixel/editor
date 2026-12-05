// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { InvalidSettingsError } from "#src/project/node/errors/InvalidSettingsError.ts";
import { readArchivedSettings } from "#src/project/node/SettingsArchive.ts";

describe("readArchivedSettings", () => {
  test("reads no section from an archive without settings", () => {
    assert.deepEqual(readArchivedSettings(undefined), {});
  });

  test("drops the sections it does not archive", () => {
    const sections = readArchivedSettings({
      version: 1,
      sections: {
        game: {
          start: "scene-castle"
        },
        snapshot: {
          delay: 500,
          maxDelay: 10_000
        },
        weather: {
          rain: true
        }
      }
    });

    assert.deepEqual(sections, {
      game: {
        start: "scene-castle"
      }
    });
  });

  test("refuses an invalid section or another version", () => {
    assert.throws(
      () => readArchivedSettings({
        version: 1,
        sections: {
          physics: {
            engine: "unknown"
          }
        }
      }),
      InvalidSettingsError
    );
    assert.throws(
      () => readArchivedSettings({
        version: 1,
        sections: {
          loop: {
            fixedFps: 0,
            frameRate: "adaptive",
            maxFps: 60,
            smoothPacing: false
          }
        }
      }),
      InvalidSettingsError
    );
    assert.throws(
      () => readArchivedSettings({
        version: 2,
        sections: {}
      }),
      InvalidSettingsError
    );
  });
});
