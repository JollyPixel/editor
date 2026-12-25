// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { TestStudio } from "@jolly-pixel/golem.kit/testing";

// Import Internal Dependencies
import {
  createEnvironmentFile,
  environmentAssetKind
} from "#src/index.ts";
import { GOLEM_KINDS } from "#src/golem/index.ts";

async function openEnvironment() {
  const studio = new TestStudio({ kinds: GOLEM_KINDS });
  const { id, room } = studio.host("environments/dusk.environment.json", environmentAssetKind());

  return {
    room,
    environment: await studio.open(id, "environment")
  };
}

describe("EnvironmentAsset", () => {
  test("merges fields into sections while a person changes another one", async() => {
    const { environment, room } = await openEnvironment();
    const file = environment.read();
    const toneMapping = { kind: "aces", exposure: 1 } as const;

    await room.receive({ action: "environment-changed", set: { toneMapping } });
    const changed = await environment.change({
      fog: { kind: "exp2", density: 0.05 },
      sun: { elevation: 12 },
      ambient: { intensity: 0.4 }
    });
    await environment.settled();

    assert.deepEqual(changed, ["sun", "ambient", "fog"]);
    assert.deepEqual(environment.read(), {
      ...file,
      toneMapping,
      sun: { ...createEnvironmentFile("studio").sun, elevation: 12 },
      ambient: { ...file.ambient, intensity: 0.4 },
      fog: { kind: "exp2", color: "#c8d2dc", density: 0.05 }
    });
  });

  test("starts from a preset, and sends nothing for a field the kind lacks or without a change", async() => {
    const { environment, room } = await openEnvironment();

    await environment.change({ preset: "night", glow: { strength: 2 } });
    await environment.settled();
    assert.deepEqual(environment.read(), {
      ...createEnvironmentFile("night"),
      glow: { strength: 2, radius: 0.4 }
    });

    const sent = room.sent.length;
    await assert.rejects(
      environment.change({ fog: { density: 0.1 }, sky: { kind: "day" } }),
      { name: "TypeError", message: /^fog\.density does not apply/ }
    );
    assert.deepEqual(await environment.change({ sky: { kind: "night" } }), []);
    assert.equal(room.sent.length, sent);

    await environment.change({ sky: { kind: "color" }, sun: null, glow: null });
    const { sky, sun, glow } = environment.read();
    assert.deepEqual({ sky, sun, glow }, { sky: { kind: "color", color: "#20252b" }, sun: null, glow: null });
  });
});
