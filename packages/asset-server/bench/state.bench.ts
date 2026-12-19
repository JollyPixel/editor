// Import Third-party Dependencies
import { MemoryAssetSource } from "@jolly-pixel/asset-source";
import {
  defineSuite,
  mulberry32,
  runSuites
} from "@jolly-pixel/bench";

// Import Internal Dependencies
import {
  BINARY_KIND,
  sceneDependencies
} from "./_fixtures.ts";
import { DependencyIndex } from "../src/index.ts";
import { AssetIndex } from "../src/storage/AssetIndex.ts";
import { ProjectionState } from "../src/storage/projection/ProjectionState.ts";

// CONSTANTS
const kAssetCounts = [1_000, 10_000];
const kHex = "0123456789abcdef";
const kIdLength = 32;

const suite = defineSuite("asset-server / state files", (bench) => {
  for (const assets of kAssetCounts) {
    const source = new MemoryAssetSource();
    const state = new ProjectionState(source);
    const index = new AssetIndex(source);
    const dependencies = new DependencyIndex();
    const ids = assetIds(assets);

    for (const [position, id] of ids.entries()) {
      state.advance(id, position + 1);
      index.set({
        id,
        path: `assets/${Math.floor(position / 100)}/file-${position}.bin`,
        kind: BINARY_KIND
      });
      dependencies.set(
        id,
        sceneDependencies(position).map((reference, offset) => {
          return {
            id: ids[position - offset - 1],
            kind: reference.kind
          };
        })
      );
    }

    let sink: unknown = null;
    bench
      .add(`projection state save [${assets} assets]`, () => state.save())
      .add(`asset index save [${assets} assets]`, () => index.save())
      .add(`dependency snapshot [${assets} assets]`, () => {
        sink = dependencies.toJSON();
      });
    void sink;
  }
});

export default suite;

function assetIds(
  count: number
): string[] {
  const random = mulberry32(count);
  const ids: string[] = [];
  for (let index = 0; index < count; index++) {
    let id = "";
    for (let digit = 0; digit < kIdLength; digit++) {
      id += kHex[Math.floor(random() * kHex.length)];
    }
    ids.push(id);
  }

  return ids;
}

if (import.meta.main) {
  await runSuites([suite]);
}
