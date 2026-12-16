// Import Internal Dependencies
import { AssetPath } from "./AssetPath.ts";
import type { CatalogLayout } from "./CatalogLayout.ts";

export class CollapsedFolders {
  readonly paths: ReadonlySet<string>;

  constructor(
    paths: Iterable<string>
  ) {
    this.paths = new Set(paths);
  }

  has(
    folder: AssetPath
  ): boolean {
    return this.paths.has(folder.toString());
  }

  collapse(
    folders: Iterable<AssetPath>
  ): CollapsedFolders {
    return new CollapsedFolders([
      ...this.paths,
      ...Array.from(folders, String)
    ]);
  }

  expand(
    folders: Iterable<AssetPath>
  ): CollapsedFolders {
    const expanded = new Set(Array.from(folders, String));

    return this.#keep((path) => !expanded.has(path));
  }

  reveal(
    folder: AssetPath
  ): CollapsedFolders {
    return this.#keep((path) => {
      const collapsed = AssetPath.parse(path);

      return !folder.equals(collapsed) && !folder.isUnder(collapsed);
    });
  }

  follow(
    from: AssetPath,
    to: AssetPath
  ): CollapsedFolders {
    return this.collapse(Array.from(
      this.paths,
      (path) => AssetPath.parse(path).rebase(from, to)
    ));
  }

  forgetRemoved(
    before: CatalogLayout,
    after: CatalogLayout
  ): CollapsedFolders {
    return this.#keep(
      (path) => !before.hasFolder(path) || after.hasFolder(path)
    );
  }

  #keep(
    keeps: (path: string) => boolean
  ): CollapsedFolders {
    const kept = [...this.paths].filter(keeps);

    return kept.length === this.paths.size ? this : new CollapsedFolders(kept);
  }
}
