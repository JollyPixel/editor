// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, it } from "node:test";

// Import Internal Dependencies
import {
  StatsRecorder
} from "#src/metrics/StatsRecorder.ts";
import type {
  MetricDefinition,
  MetricSource
} from "#src/index.ts";

function createSource(
  ...metrics: MetricDefinition[]
): MetricSource {
  return { metrics };
}

describe("StatsRecorder - sources", () => {
  it("registers every metric a source describes", () => {
    const recorder = new StatsRecorder();
    recorder.addSource(
      createSource(
        { id: "chunks", label: "chunks", sample: () => 2 },
        { id: "meshes", label: "meshes", sample: () => 3 }
      )
    );
    const ids = recorder.definitions.map(({ id }) => id);

    assert.ok(ids.includes("chunks"));
    assert.ok(ids.includes("meshes"));
  });

  it("releases every metric of a source at once", () => {
    const recorder = new StatsRecorder();
    const release = recorder.addSource(
      createSource(
        { id: "chunks", label: "chunks" },
        { id: "meshes", label: "meshes" }
      )
    );
    release();
    const ids = recorder.definitions.map(({ id }) => id);

    assert.ok(!ids.includes("chunks"));
    assert.ok(!ids.includes("meshes"));
  });

  it("registers nothing when one metric of a source collides", () => {
    const recorder = new StatsRecorder();
    recorder.addMetric({ id: "meshes", label: "meshes" });

    assert.throws(
      () => recorder.addSource(
        createSource(
          { id: "chunks", label: "chunks" },
          { id: "meshes", label: "meshes" }
        )
      ),
      /Stats metric already exists: meshes/
    );
    assert.ok(
      !recorder.definitions.some(({ id }) => id === "chunks")
    );
  });

  it("stops sampling a metric that was removed", () => {
    const recorder = new StatsRecorder();
    let samples = 0;
    const release = recorder.addMetric({
      id: "chunks",
      label: "chunks",
      sample: () => ++samples
    });

    release();
    recorder.begin();
    recorder.end();

    assert.equal(samples, 0);
    assert.equal(recorder.removeMetric("chunks"), false);
  });

  it("moves the revision whenever the registered metrics change", () => {
    const recorder = new StatsRecorder();
    const initial = recorder.revision;
    const release = recorder.addSource(
      createSource({ id: "chunks", label: "chunks" })
    );

    assert.notEqual(recorder.revision, initial);
    const added = recorder.revision;
    release();
    assert.notEqual(recorder.revision, added);

    const released = recorder.revision;
    recorder.removeMetric("absent");
    assert.equal(recorder.revision, released);
  });

  it("leaves a metric re-added under the same id to its new owner", () => {
    const recorder = new StatsRecorder();
    const release = recorder.addSource(
      createSource({ id: "chunks", label: "chunks" })
    );
    release();
    recorder.addMetric({ id: "chunks", label: "chunks again" });
    release();

    assert.equal(
      recorder.definitions.find(({ id }) => id === "chunks")?.label,
      "chunks again"
    );
  });

  it("freezes the definitions it hands out", () => {
    const recorder = new StatsRecorder();
    const palette = { ink: "red" };
    recorder.addMetric({ id: "chunks", label: "chunks", palette });
    palette.ink = "blue";
    const definition = recorder.definitions.find(({ id }) => id === "chunks");

    assert.ok(Object.isFrozen(definition));
    assert.equal(definition?.palette?.ink, "red");
  });
});
