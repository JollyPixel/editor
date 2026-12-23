// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import type { PixelDocument } from "#src/PixelDocument.ts";
import { InvalidNormalMapSettingsError } from "#src/normal/errors/InvalidNormalMapSettingsError.ts";
import { NormalMapConfig } from "#src/normal/NormalMapConfig.ts";
import type { IslandFace } from "#src/normal/types.ts";
import { isNormalMapCommand } from "#src/sync/normalMapCommands.ts";
import type { PixelCommand } from "#src/sync/PixelCommand.ts";
import {
  createDocument,
  createPeers,
  stackedRegion
} from "./helpers/document/document.ts";

function zoneIds(
  doc: PixelDocument
): string[] {
  return doc.normalMap?.zones.map((zone) => zone.regionId) ?? [];
}

function createZonedDocument(
  events: PixelCommand[],
  ...regionIds: string[]
) {
  const doc = createDocument(events, 8);
  doc.enableNormalMap();
  for (const regionId of regionIds) {
    doc.uv.restore(stackedRegion(regionId));
    doc.assignNormalMapZone({ regionId, settings: "off" });
  }
  events.length = 0;

  return doc;
}

describe("PixelDocument normal map", () => {
  test("is off by default, enable and disable are undoable commands", () => {
    const events: PixelCommand[] = [];
    const doc = createDocument(events);
    const config = NormalMapConfig.create().toJSON();
    const changes: (string[] | null)[] = [];
    const configs: unknown[] = [doc.normalMap];
    doc.on("normal-map-changed", (event) => {
      changes.push(event.regionIds);
      configs.push(event.config?.toJSON() ?? null);
    });

    doc.enableNormalMap();
    doc.disableNormalMap();
    doc.undo();
    doc.undo();
    assert.deepEqual(configs, [null, config, null, config, null]);
    assert.equal(doc.normalMap, null);

    assert.deepEqual(events, [config, null, config, null].map((each) => {
      return { action: "normal-map-toggled", metadata: { config: each } };
    }));
    assert.deepEqual(changes, [null, null, null, null]);
  });

  test("patching defaults sends only the patched fields, both ways", () => {
    const events: PixelCommand[] = [];
    const doc = createZonedDocument(events);

    doc.patchNormalMapDefaults({ strength: 5 });
    doc.undo();
    assert.equal(doc.normalMap?.defaults.strength, 2);
    doc.redo();
    assert.equal(doc.normalMap?.defaults.strength, 5);

    assert.deepEqual(events, [5, 2, 5].map((strength) => {
      return { action: "normal-map-defaults-patched", metadata: { patch: { strength } } };
    }));
  });

  test("an invalid patch throws without recording anything", () => {
    const events: PixelCommand[] = [];
    const doc = createZonedDocument(events);
    assert.throws(
      () => doc.patchNormalMapDefaults({ strength: -1 }),
      InvalidNormalMapSettingsError
    );

    assert.deepEqual(events, []);
    assert.equal(doc.normalMap?.defaults.strength, 2);
    assert.equal(doc.state.undoCount, 1);
  });

  test("edits, local or remote, are ignored while the feature is off", () => {
    const events: PixelCommand[] = [];
    const doc = createDocument(events);
    doc.patchNormalMapDefaults({ strength: 5 });
    doc.assignNormalMapZone({ regionId: "a", settings: "off" });
    doc.deleteNormalMapZone("a");
    doc.disableNormalMap();
    assert.deepEqual(events, []);
    assert.equal(doc.canUndo, false);

    doc.applyRemoteCommand({
      action: "normal-map-defaults-patched",
      metadata: { patch: { strength: 5 } }
    });
    doc.applyRemoteCommand({
      action: "normal-map-zone-set",
      metadata: { zone: { regionId: "a", settings: "off" }, index: 0 }
    });
    assert.equal(doc.normalMap, null);
  });

  test("every command reaches a peer without history or echo", () => {
    const { local, peer, sent, echoed } = createPeers();
    local.enableNormalMap();
    local.patchNormalMapDefaults({ strength: 5 });
    local.assignNormalMapZone({ regionId: "a", settings: "off" });
    local.assignNormalMapZone({ regionId: "b", settings: { strength: 4 } });
    local.deleteNormalMapZone("a");

    assert.deepEqual(peer.normalMap?.toJSON(), local.normalMap?.toJSON());
    assert.deepEqual(zoneIds(peer), ["b"]);
    assert.ok(sent.every(isNormalMapCommand));
    assert.equal(isNormalMapCommand({ action: "uv-region-deleted" }), false);
    assert.equal(peer.canUndo, false);
    assert.deepEqual(echoed, []);
  });

  test("loadSnapshot replaces the config", () => {
    const doc = createZonedDocument([], "a");
    const snapshot = { size: { x: 2, y: 2 }, pixels: new Uint8ClampedArray(16) };

    doc.loadSnapshot({
      ...snapshot,
      normalMap: NormalMapConfig.create({ strength: 3 }).toJSON()
    });
    assert.equal(doc.normalMap?.defaults.strength, 3);
    doc.loadSnapshot(snapshot);
    assert.equal(doc.normalMap, null);
  });
});

describe("PixelDocument normal map zones", () => {
  test("a new zone undoes as a deletion, a replacement restores the previous one", () => {
    const events: PixelCommand[] = [];
    const doc = createZonedDocument(events);
    const changes: (string[] | null)[] = [];
    doc.on("normal-map-changed", (event) => changes.push(event.regionIds));
    const inverted = { regionId: "a", settings: { invert: true } };

    doc.assignNormalMapZone(inverted);
    doc.assignNormalMapZone({ regionId: "a", settings: "off" });
    doc.undo();
    assert.deepEqual(doc.normalMap?.findZone("a"), inverted);
    doc.undo();
    assert.deepEqual(zoneIds(doc), []);

    assert.deepEqual(events.map(({ metadata }) => metadata), [
      { zone: inverted, index: 0 },
      { zone: { regionId: "a", settings: "off" }, index: 0 },
      { zone: inverted, index: 0 },
      { regionId: "a" }
    ]);
    assert.deepEqual(changes, [["a"], ["a"], ["a"], ["a"]]);
  });

  test("undoing a deletion and redoing a new zone put it back at its index", () => {
    const doc = createZonedDocument([], "a", "b", "c");
    doc.deleteNormalMapZone("b");
    assert.deepEqual(zoneIds(doc), ["a", "c"]);
    doc.undo();
    assert.deepEqual(zoneIds(doc), ["a", "b", "c"]);

    const redone = createZonedDocument([]);
    redone.assignNormalMapZone({ regionId: "a", settings: "off" });
    redone.undo();
    redone.applyRemoteCommand({
      action: "normal-map-zone-set",
      metadata: { zone: { regionId: "b", settings: "off" }, index: 0 }
    });
    redone.redo();
    assert.deepEqual(zoneIds(redone), ["a", "b"]);
  });

  test("deleting an owned UV region removes its zone in the same entry", () => {
    const events: PixelCommand[] = [];
    const doc = createZonedDocument(events, "a", "b");
    doc.uv.delete("a");
    assert.deepEqual(zoneIds(doc), ["b"]);

    const seen: string[][] = [];
    doc.history.on("change", () => seen.push(zoneIds(doc)));
    doc.undo();
    assert.notEqual(doc.uv.get("a"), undefined);
    doc.redo();

    assert.deepEqual(seen, [["a", "b"], ["b"]]);
    assert.deepEqual(events.map(({ action }) => action), [
      "uv-region-deleted",
      "uv-region-created",
      "normal-map-zone-set",
      "normal-map-zone-deleted",
      "uv-region-deleted"
    ]);
  });

  test("a remote region deletion removes its zone, an external region keeps it", () => {
    const doc = createZonedDocument([], "a", "block");
    const changes: (string[] | null)[] = [];
    doc.on("normal-map-changed", (event) => changes.push(event.regionIds));
    doc.disownUvRegions((id) => id === "block");

    doc.applyRemoteCommand({ action: "uv-region-deleted", metadata: { id: "a" } });
    doc.uv.delete("block");
    assert.deepEqual(zoneIds(doc), ["block"]);
    assert.deepEqual(changes, [["a"]]);
  });
});

describe("PixelDocument islands", () => {
  test("are kept until a UV region or the size changes", () => {
    const doc = createDocument([], 8);
    let changes = 0;
    doc.on("islands-changed", () => changes++);
    assert.equal(doc.islands, doc.islands);
    assert.equal(doc.normals.islands.islandsInRegion("tile").length, 0);

    const edits: Record<string, () => unknown> = {
      create: () => doc.uv.restore(stackedRegion("tile")),
      move: () => doc.uv.move("tile", { x: 1, y: 1, width: 2, height: 2 }),
      resize: () => doc.uv.resize("tile", { x: 1, y: 1, width: 3, height: 2 }),
      mirror: () => doc.uv.mirror("tile", "horizontal"),
      "resize texture": () => doc.resize({ x: 4, y: 4 }),
      "replace texture": () => doc.clearTexture(),
      delete: () => doc.uv.delete("tile")
    };
    for (const [name, edit] of Object.entries(edits)) {
      const { islands } = doc;
      changes = 0;
      edit();
      assert.equal(changes, 1, name);
      assert.notEqual(doc.islands, islands, name);
      assert.equal(doc.normals.islands.islandsInRegion("tile").length, name === "delete" ? 0 : 1, name);
    }
  });

  test("follow the supplied faces instead of the UV regions until released", () => {
    const doc = createDocument([], 8);
    const faces: IslandFace[] = [{
      regionId: "brick",
      geometry: { x: 0, y: 0, width: 4, height: 4 }
    }];
    function islandCounts(): number[] {
      return ["brick", "glass", "tile"].map((id) => doc.islands.islandsInRegion(id).length);
    }
    let changes = 0;
    doc.on("islands-changed", () => changes++);

    const releaseStale = doc.useIslandFaces(() => []);
    const release = doc.useIslandFaces(() => faces);
    releaseStale();
    doc.uv.restore(stackedRegion("tile"));
    assert.equal(changes, 2);
    assert.deepEqual(islandCounts(), [1, 0, 0]);

    faces.push({ regionId: "glass", geometry: { x: 4, y: 4, width: 4, height: 4 } });
    doc.invalidateIslands();
    assert.deepEqual(islandCounts(), [1, 1, 0]);

    release();
    assert.equal(changes, 4);
    assert.deepEqual(islandCounts(), [0, 0, 1]);
  });
});
