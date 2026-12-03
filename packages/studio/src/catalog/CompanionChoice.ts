// Import Third-party Dependencies
import type { AssetRecordData } from "@jolly-pixel/asset";

// Import Internal Dependencies
import type {
  AssetKindEntry,
  AssetKindSet
} from "./AssetKindSet.ts";
import type { AssetDependencies } from "./AssetTreeModel.ts";

export type CompanionLinks = Readonly<Record<string, string>>;

export interface CompanionSlot {
  readonly entry: AssetKindEntry;
  readonly candidates: readonly AssetRecordData[];
}

export interface CompanionCatalog {
  readonly dependencies: Pick<AssetDependencies, "listDependents">;
  records(): Iterable<AssetRecordData>;
}

export interface CompanionPrompt {
  chooseCompanions(
    choice: CompanionChoice
  ): Promise<CompanionLinks | null>;
}

export class CompanionChoice {
  readonly owner: AssetKindEntry;
  readonly slots: readonly CompanionSlot[];

  constructor(
    owner: AssetKindEntry,
    kinds: Pick<AssetKindSet, "findEntry">,
    catalog: CompanionCatalog
  ) {
    this.owner = owner;
    this.slots = companionSlots(owner, kinds, catalog);
  }

  ask(
    prompt: CompanionPrompt
  ): Promise<CompanionLinks | null> {
    return this.slots.length === 0 ?
      Promise.resolve({}) :
      prompt.chooseCompanions(this);
  }
}

function companionSlots(
  owner: AssetKindEntry,
  kinds: Pick<AssetKindSet, "findEntry">,
  catalog: CompanionCatalog
): CompanionSlot[] {
  const { companions = [] } = owner;
  if (companions.length === 0) {
    return [];
  }

  const records = [...catalog.records()];
  const kindOf = new Map(records.map((record) => [record.id, record.kind]));

  return companions.flatMap((kind) => {
    const entry = kinds.findEntry(kind);
    const ranked = records
      .filter((record) => record.kind === kind)
      .map((record) => {
        return {
          record,
          usage: catalog.dependencies
            .listDependents(record.id)
            .filter((dependentId) => kindOf.get(dependentId) === owner.kind)
            .length
        };
      })
      .sort((left, right) => right.usage - left.usage ||
        left.record.path.localeCompare(right.record.path));

    return entry === undefined || ranked.length === 0 ? [] : [{
      entry,
      candidates: ranked.map(({ record }) => record)
    }];
  });
}
