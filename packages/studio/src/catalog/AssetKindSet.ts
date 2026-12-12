// Import Third-party Dependencies
import type {
  IconName,
  JollyOption
} from "@jolly-pixel/ui";
import type { CapabilityDeclaration } from "@jolly-pixel/network";
import type { KindPreview } from "@jolly-pixel/server";

// Import Internal Dependencies
import type { AssetKindRules } from "./AssetTreeModel.ts";
import { AssetPath } from "./AssetPath.ts";
import { InvalidAssetNameError } from "./errors/InvalidAssetNameError.ts";

// CONSTANTS
const kFallbackIcon: IconName = "file";
const kNoEditorDetail = "no editor";
const kNewAssetPrefix = "New ";

export interface AssetKindEntry {
  readonly kind: string;
  readonly label: string;
  readonly extension: string;
  readonly icon?: IconName;
  readonly creatable?: boolean;
  readonly convertsFrom?: readonly string[];
  readonly extensions: readonly string[];
  readonly companions?: readonly string[];
  readonly parts?: readonly string[];
  readonly maxContentBytes?: number;
  readonly preview?: KindPreview;
  readonly capabilities?: readonly CapabilityDeclaration[];
}

export interface KindEditor {
  readonly package: string;
  readonly kinds: readonly string[];
}

export interface KindEditorRow {
  /**
   * `null` for the kinds no editor opens.
   */
  readonly package: string | null;
  readonly kinds: readonly AssetKindEntry[];
}

interface ExtensionMatch {
  readonly entry: AssetKindEntry;
  readonly extension: string;
}

export interface AssetKindSetInit {
  kinds: Iterable<AssetKindEntry>;
  editors: Iterable<KindEditor>;
  maxContentBytes: number;
}

export class AssetKindSet implements AssetKindRules {
  static readonly EMPTY = new AssetKindSet({
    kinds: [],
    editors: [],
    maxContentBytes: 0
  });

  readonly entries: readonly AssetKindEntry[];
  readonly maxContentBytes: number;

  #byKind: ReadonlyMap<string, AssetKindEntry>;
  #editors: readonly KindEditor[];
  #editable: ReadonlySet<string>;

  constructor(
    init: AssetKindSetInit
  ) {
    this.entries = Object.freeze(
      Array.from(
        init.kinds,
        (entry) => Object.freeze({ ...entry })
      )
    );
    this.#byKind = new Map(
      this.entries.map((entry) => [entry.kind, entry])
    );
    this.#editors = Array.from(init.editors, (editor) => {
      return {
        package: editor.package,
        kinds: [...editor.kinds]
      };
    });
    this.#editable = new Set(
      this.#editors.flatMap((editor) => editor.kinds)
    );
    this.maxContentBytes = init.maxContentBytes;
  }

  byEditor(): KindEditorRow[] {
    const rows: KindEditorRow[] = this.#editors.map((editor) => {
      return {
        package: editor.package,
        kinds: editor.kinds.flatMap((kind) => this.#byKind.get(kind) ?? [])
      };
    });
    const orphans = this.entries.filter((entry) => !this.#editable.has(entry.kind));
    if (orphans.length > 0) {
      rows.push({
        package: null,
        kinds: orphans
      });
    }

    return rows;
  }

  has(
    kind: string
  ): boolean {
    return this.#byKind.has(kind);
  }

  findEntry(
    kind: string
  ): AssetKindEntry | undefined {
    return this.#byKind.get(kind);
  }

  storesOneFile(
    kind: string
  ): boolean {
    return (this.#byKind.get(kind)?.parts?.length ?? 0) === 0;
  }

  convertingFrom(
    format: string
  ): AssetKindEntry[] {
    return this.entries.filter(
      (entry) => entry.convertsFrom?.includes(format) === true
    );
  }

  resolve(
    name: string
  ): AssetKindEntry | undefined {
    return this.#match(AssetPath.parse(name))?.entry;
  }

  nameAsset(
    kind: string,
    path: AssetPath,
    name: string
  ): AssetPath {
    const match = this.#match(path.withName(name));
    if (match !== undefined && match.entry.kind !== kind) {
      throw new InvalidAssetNameError(
        name,
        `"${match.extension}" files are ${match.entry.label} assets`
      );
    }

    return path.withNameKeepingExtension(
      name,
      match?.extension ?? this.#findKindExtension(kind, path) ?? path.extension
    );
  }

  contentLimit(
    entry: AssetKindEntry | undefined
  ): number {
    return entry?.maxContentBytes ?? this.maxContentBytes;
  }

  kindLabel(
    kind: string
  ): string {
    return this.#byKind.get(kind)?.label ?? kind;
  }

  kindIcon(
    kind: string
  ): IconName {
    return this.#byKind.get(
      kind
    )?.icon ?? kFallbackIcon;
  }

  canEdit(
    kind: string
  ): boolean {
    return this.#editable.has(kind);
  }

  previewSource(
    kind: string
  ): KindPreview | undefined {
    return this.#byKind.get(kind)?.preview;
  }

  kindDetail(
    kind: string
  ): string | undefined {
    return this.canEdit(kind)
      ? undefined
      : kNoEditorDetail;
  }

  trimExtension(
    kind: string,
    name: string
  ): string {
    const extension = this.#findKindExtension(kind, AssetPath.parse(name));

    return extension === null || name === extension ?
      name :
      name.slice(0, -extension.length);
  }

  #match(
    path: AssetPath
  ): ExtensionMatch | undefined {
    let match: ExtensionMatch | undefined;
    for (const entry of this.entries) {
      const extension = path.matchExtension(entry.extensions);
      if (extension !== null && extension.length > (match?.extension.length ?? 0)) {
        match = {
          entry,
          extension
        };
      }
    }

    return match;
  }

  #findKindExtension(
    kind: string,
    path: AssetPath
  ): string | null {
    return path.matchExtension(
      this.#byKind.get(kind)?.extensions ?? []
    );
  }

  toOptions(): JollyOption<string>[] {
    return this.entries.map(({ kind, label }) => {
      return {
        value: kind,
        label,
        icon: this.kindIcon(kind)
      };
    });
  }
}

export function newAssetName(
  entry: AssetKindEntry
): string {
  const { label } = entry;

  return `${kNewAssetPrefix}${label.charAt(0).toLowerCase()}${label.slice(1)}`;
}
