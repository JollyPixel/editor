// Import Third-party Dependencies
import {
  defineSuite,
  runSuites
} from "@jolly-pixel/bench";

// Import Internal Dependencies
import { MemoryAssetSource } from "../src/index.ts";
import {
  ASSET_BYTES,
  assetPaths,
  cycle
} from "./_fixtures.ts";

// CONSTANTS
const kLargeBytes = 1_048_576;
const kLargePath = "large.bin";

const suite = defineSuite("asset-source / memory", async(bench) => {
  const paths = assetPaths();
  const data = new Uint8Array(ASSET_BYTES);
  const source = new MemoryAssetSource(
    paths.map((assetPath) => [assetPath, data] as const)
  );
  await source.write(kLargePath, new Uint8Array(kLargeBytes));
  const nextPath = cycle(paths);

  bench
    .add("read [4 KiB]", () => source.read(nextPath()))
    .add("read [1 MiB]", () => source.read(kLargePath))
    .add("write [4 KiB]", () => source.write(nextPath(), data))
    .add(`list [${paths.length} files]`, () => source.list())
    .add(`folders [${paths.length} files]`, () => source.folders())
    .add(`deleteFolder [kept, ${paths.length} files]`, () => source.deleteFolder("folder1"));
});

export default suite;

if (import.meta.main) {
  await runSuites([suite]);
}
