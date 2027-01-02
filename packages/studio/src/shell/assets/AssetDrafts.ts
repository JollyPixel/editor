// Import Internal Dependencies
import {
  newAssetName,
  type AssetKindEntry,
  type AssetKindSet
} from "../../catalog/AssetKindSet.ts";
import type { AssetPath } from "../../catalog/AssetPath.ts";
import type { AssetLeafData } from "../../catalog/AssetTreeModel.ts";
import {
  CompanionChoice,
  type CompanionCatalog
} from "../../catalog/CompanionChoice.ts";
import type { AssetDraftInit } from "../../catalog/PendingAssets.ts";
import type { AssetCommands } from "./AssetCommands.ts";
import type { AssetActionPrompts } from "./AssetTreeViewOptions.ts";

export interface AssetDraftsOptions {
  catalog: CompanionCatalog;
  kinds: AssetKindSet;
  commands: Pick<AssetCommands, "create" | "duplicate">;
  prompts: Pick<AssetActionPrompts, "chooseCompanions" | "chooseCopies">;
}

export class AssetDrafts {
  #catalog: CompanionCatalog;
  #kinds: AssetKindSet;
  #commands: AssetDraftsOptions["commands"];
  #prompts: AssetDraftsOptions["prompts"];

  constructor(
    options: AssetDraftsOptions
  ) {
    this.#catalog = options.catalog;
    this.#kinds = options.kinds;
    this.#commands = options.commands;
    this.#prompts = options.prompts;
  }

  create(
    entry: AssetKindEntry,
    folder: AssetPath
  ): AssetDraftInit {
    return {
      path: folder.child(`${newAssetName(entry)}${entry.extension}`),
      kind: entry.kind,
      icon: this.#kinds.kindIcon(entry.kind),
      status: "Creating",
      prepare: async() => {
        const choice = new CompanionChoice(entry, this.#kinds, this.#catalog);
        const companions = await choice.ask(this.#prompts);

        return companions === null ?
          null :
          (path) => this.#commands.create(path, entry, companions);
      }
    };
  }

  duplicate(
    asset: AssetLeafData,
    path: AssetPath
  ): AssetDraftInit {
    return {
      path,
      kind: asset.kind,
      icon: this.#kinds.kindIcon(asset.kind),
      status: "Duplicating",
      prepare: async(model) => {
        const companions = model.listCompanions(asset.id);
        const copied = companions.length === 0 ?
          [] :
          await this.#prompts.chooseCopies(asset, companions);

        return copied === null ?
          null :
          (named) => this.#commands.duplicate(asset, named, copied);
      }
    };
  }
}
