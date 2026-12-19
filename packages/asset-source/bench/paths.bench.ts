// Import Third-party Dependencies
import {
  batched,
  defineSuite,
  runSuites
} from "@jolly-pixel/bench";

// Import Internal Dependencies
import {
  FolderSet,
  isStatePath,
  normalizeAssetPath
} from "../src/index.ts";
import {
  assetPaths,
  cycle
} from "./_fixtures.ts";

const suite = defineSuite("asset-source / paths", (bench) => {
  const paths = assetPaths();
  const nextPath = cycle(paths);
  const known = new FolderSet();
  for (const assetPath of paths) {
    known.addParents(assetPath);
  }
  let sink = 0;

  bench
    .add("normalizeAssetPath", batched(() => {
      sink += normalizeAssetPath(nextPath()).length;
    }))
    .add("isStatePath", batched(() => {
      sink += Number(isStatePath(nextPath()));
    }))
    .add("FolderSet#addParents [new set]", batched(() => {
      sink += new FolderSet().addParents(nextPath()).size;
    }))
    .add("FolderSet#addParents [known parents]", batched(() => {
      sink += known.addParents(nextPath()).size;
    }))
    .add(`FolderSet#prune [kept, ${paths.length} files]`, () => {
      sink += known.prune("folder1", paths).length;
    });
});

export default suite;

if (import.meta.main) {
  await runSuites([suite]);
}
