// Import Node.js Dependencies
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { setImmediate as settle } from "node:timers/promises";

// Import Third-party Dependencies
import {
  GROUND_MATERIAL,
  type CliffSurface,
  type DecodedMaterialImage,
  type MaterialImage,
  type MaterialMap,
  type MaterialSurface
} from "@jolly-pixel/terrain.renderer";

// Import Internal Dependencies
import { TerrainDocument } from "#src/network/client.ts";
import {
  TerrainMaterialBridge,
  type MaterialImageHold
} from "#src/runtime/index.ts";

interface LabelledImage extends DecodedMaterialImage {
  readonly label: string;
}

class RecordingView {
  events: string[] = [];
  materialTextureSize = 1024;
  cliff: CliffSurface | null = null;

  materialChanged(
    slot: number,
    surface: MaterialSurface
  ): void {
    this.events.push(`material ${slot} tiling ${surface.tiling}`);
  }

  materialRemoved(
    slot: number
  ): void {
    this.events.push(`removed ${slot}`);
  }

  writeMaterialMap(
    slot: number,
    map: MaterialMap,
    image: MaterialImage | null
  ): void {
    const label = image === null ? "none" : `${(image as LabelledImage).label}@${image.width}`;
    this.events.push(`${map} ${slot} ${label}`);
  }

  writes(): string[] {
    return this.events.filter((event) => /^albedo /.test(event));
  }
}

function bridgeSetup() {
  const document = new TerrainDocument();
  document.load({ chunks: [{ x: 0, z: 0 }] });
  const view = new RecordingView();
  const contents = new Map<string, string>();
  const listeners = new Map<string, Array<() => void>>();
  const held: string[] = [];
  const released: string[] = [];

  const bridge = new TerrainMaterialBridge({
    materials: document.materials,
    view,
    images: {
      hold(assetId, changed): MaterialImageHold {
        held.push(assetId);
        listeners.set(assetId, [...(listeners.get(assetId) ?? []), changed]);

        return {
          read: () => Promise.resolve(new TextEncoder().encode(contents.get(assetId) ?? assetId)),
          release: () => released.push(assetId)
        };
      }
    },
    decode: (bytes, size) => Promise.resolve<LabelledImage>({
      label: new TextDecoder().decode(bytes),
      width: size,
      height: size,
      close: () => undefined
    })
  });

  return {
    document,
    view,
    bridge,
    held,
    released,
    replace(assetId: string, content: string): void {
      contents.set(assetId, content);
      for (const changed of listeners.get(assetId) ?? []) {
        changed();
      }
    }
  };
}

function texture(
  id: string
) {
  return { id, kind: "texture" };
}

describe("TerrainMaterialBridge", () => {
  test("a synced material reaches the view with its images decoded at the texture size", async() => {
    const { document, view, bridge } = bridgeSetup();
    document.updateMaterial(GROUND_MATERIAL.id, { albedo: texture("grass"), tiling: 8 });
    bridge.sync();
    await settle();

    assert.ok(view.events.includes("material 0 tiling 8"));
    assert.deepEqual(view.writes(), ["albedo 0 grass@1024"]);
  });

  test("an image whose content changes is drawn again", async() => {
    const { document, view, bridge, replace } = bridgeSetup();
    document.updateMaterial(GROUND_MATERIAL.id, { albedo: texture("grass") });
    bridge.sync();
    await settle();
    view.events.length = 0;

    replace("grass", "grass-v2");
    await settle();

    assert.deepEqual(view.writes(), ["albedo 0 grass-v2@1024"]);
  });

  test("a removed material releases its images and leaves the view", async() => {
    const { document, view, bridge, held, released } = bridgeSetup();
    const rock = document.addMaterial({ albedo: texture("rock") });
    assert.ok(rock !== null);
    bridge.sync();
    document.removeMaterial(rock);
    bridge.sync();
    await settle();

    assert.deepEqual(held, ["rock"]);
    assert.deepEqual(released, ["rock"]);
    assert.ok(view.events.includes("removed 1"));
    assert.ok(!view.writes().includes("albedo 1 rock@1024"));
  });

  test("the cliff material reaches the view by its slot, and leaves it with the material", () => {
    const { document, view, bridge } = bridgeSetup();
    const rock = document.addMaterial({ albedo: texture("rock") });
    assert.ok(rock !== null);
    document.changeCliff({ material: rock, angle: 40 });
    bridge.sync();
    assert.deepEqual(view.cliff, { slot: 1, angle: 40 });

    document.removeMaterial(rock);
    bridge.sync();
    assert.equal(view.cliff, null);
  });

  test("dispose releases every held image", () => {
    const { document, bridge, released } = bridgeSetup();
    document.updateMaterial(GROUND_MATERIAL.id, { albedo: texture("grass"), normal: texture("dirt") });
    bridge.sync();
    bridge.dispose();

    assert.deepEqual(released.sort(), ["dirt", "grass"]);
  });
});
