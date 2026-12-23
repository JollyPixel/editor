// Import Third-party Dependencies
import {
  expect,
  test
} from "tstyche";

// Import Internal Dependencies
import type { AssetSource } from "#src/index.ts";
import {
  DEFAULT_IGNORED_PATHS,
  FilesystemAssetSource,
  type FilesystemAssetSourceOptions
} from "#src/node.ts";

declare const source: AssetSource;

test("AssetSource exposes byte storage operations", () => {
  expect(source.read("a.png")).type.toBe<Promise<Uint8Array>>();
  expect(source.writeIfAbsent("a.png", new Uint8Array()))
    .type.toBe<Promise<boolean>>();
  expect(source.list()).type.toBe<Promise<string[]>>();
});

test("FilesystemAssetSource always watches and takes readonly ignores", () => {
  expect(new FilesystemAssetSource("assets").watch(() => undefined))
    .type.toBe<() => void>();
  expect<FilesystemAssetSourceOptions["ignore"]>()
    .type.toBe<readonly string[] | undefined>();
  expect(DEFAULT_IGNORED_PATHS).type.toBe<readonly string[]>();
});
