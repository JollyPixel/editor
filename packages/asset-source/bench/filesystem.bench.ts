// Import Third-party Dependencies
import {
  defineSuite,
  runSuites
} from "@jolly-pixel/bench";

// Import Internal Dependencies
import {
  ASSET_BYTES,
  EMPTY_FOLDER,
  assetPaths,
  benchWorkspace,
  cycle
} from "./_fixtures.ts";

const suite = defineSuite("asset-source / filesystem", async(bench) => {
  const paths = assetPaths();
  const workspace = await benchWorkspace(paths);
  const { source } = workspace;
  const data = new Uint8Array(ASSET_BYTES);
  const nextPath = cycle(paths);
  let missing = 0;

  bench
    .add("read", () => source.read(nextPath()))
    .add("exists", () => source.exists(nextPath()))
    .add("exists [missing]", () => source.exists(`folder1/sub1/missing${missing++}.json`))
    .add("write", () => source.write(nextPath(), data))
    .add("writeIfAbsent [present]", () => source.writeIfAbsent(nextPath(), data))
    .add(`list [${paths.length} files]`, () => source.list())
    .add(`folders [${paths.length} files]`, () => source.folders())
    .add(`deleteFolder [kept, ${paths.length} files]`, () => source.deleteFolder("folder1"))
    .add("deleteFolder [empty sub-folders]", () => source.deleteFolder(EMPTY_FOLDER), {
      beforeEach: () => workspace.createEmptyFolders()
    });

  return () => workspace.dispose();
});

export default suite;

if (import.meta.main) {
  await runSuites([suite]);
}
