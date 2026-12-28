// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  FRAME_RATE_OPTIONS,
  JOIN_OPTIONS,
  RETENTION_FIELDS,
  SNAPSHOT_FIELDS,
  optionCaption,
  physicsEngineOptions,
  renameLayer,
  sceneCaption,
  smoothPacingCaption,
  stepCaption
} from "../../../../src/shell/settings/project/projectFields.ts";

describe("projectFields", () => {
  test("states the physics step of the simulation rate", () => {
    assert.equal(
      stepCaption(60),
      "Physics steps at this rate: one step every 16.7 ms."
    );
    assert.equal(
      stepCaption(50),
      "Physics steps at this rate: one step every 20 ms."
    );
  });

  test("states snapshot delays in seconds from one second up", () => {
    const [delay, maxDelay] = SNAPSHOT_FIELDS;

    assert.equal(delay.caption(2_000), "Written to disk 2 s after the last edit.");
    assert.equal(
      maxDelay.caption(500),
      "An asset edited without pause is written at least every 500 ms."
    );
    assert.equal(delay.caption(0), "Written to disk as soon as an edit lands.");
  });

  test("keeps audit history forever without an age", () => {
    const [rows, versions] = RETENTION_FIELDS;

    assert.equal(rows.caption(null), "Entries are kept forever.");
    assert.equal(versions.caption(0), "Versions are kept forever.");
    assert.equal(rows.caption(1), "Entries older than 1 day are deleted.");
    assert.equal(
      versions.caption(30),
      "Versions older than 30 days are deleted; the entry and named tags stay."
    );
  });

  test("captions every join mode and frame rate option", () => {
    for (const option of [...JOIN_OPTIONS, ...FRAME_RATE_OPTIONS]) {
      assert.notEqual(option.caption, "", option.value);
    }
    assert.equal(
      optionCaption(JOIN_OPTIONS, "open"),
      "A newcomer joins at once with the default role."
    );
    assert.equal(
      optionCaption(FRAME_RATE_OPTIONS, "capped"),
      "Renders at most Max FPS frames per second."
    );
  });

  test("describes the default scene and smooth pacing from their value", () => {
    assert.equal(sceneCaption(null), "Play (F5) runs the scene of the active tab.");
    assert.equal(sceneCaption("arena"), "Play (F5) starts the game from this scene.");
    assert.notEqual(smoothPacingCaption(true), smoothPacingCaption(false));
  });

  test("offers the built-in physics engines, the project's packages and a selected one it lacks", () => {
    const jolt = {
      name: "@acme/physics.jolt",
      label: "Jolt"
    };
    const jump = "@acme/physics.jump";
    function labels(
      engine: string
    ): string[] {
      return physicsEngineOptions(engine, [jolt]).map(({ label }) => label);
    }

    assert.deepEqual(labels("rapier"), ["Rapier", "Box3D (experimental)", "Jolt"]);
    assert.deepEqual(labels(jolt.name), labels("rapier"));
    assert.deepEqual(labels(jump), [...labels("rapier"), `${jump} (not installed)`]);
  });

  test("names a layer at its index, trimmed, keeping the other set", () => {
    assert.deepEqual(
      renameLayer({ render: ["World"], collision: ["Players"] }, "render", 2, "  UI "),
      { render: ["World", "", "UI"], collision: ["Players"] }
    );
  });

  test("drops the trailing unnamed layers of a renamed set", () => {
    assert.deepEqual(
      [
        renameLayer({ render: ["World", "", "UI"], collision: [] }, "render", 2, ""),
        renameLayer({ render: [], collision: [] }, "collision", 3, " ")
      ],
      [
        { render: ["World"], collision: [] },
        { render: [], collision: [] }
      ]
    );
  });
});
