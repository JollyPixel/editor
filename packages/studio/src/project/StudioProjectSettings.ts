// Import Third-party Dependencies
import type {
  GameSection,
  RuntimeOptions
} from "@jolly-pixel/game";
import {
  type ApiFailureCode,
  type LayersSection,
  type ProjectSectionsReply,
  type ProjectSettingsReply,
  KindFilter,
  type ProjectRights
} from "@jolly-pixel/server";

// Import Internal Dependencies
import {
  REMOTE_STATE_CHANGE,
  RemoteState
} from "../api/RemoteState.ts";
import { LiveSection } from "./LiveSection.ts";
import { ProjectDrafts } from "./ProjectDrafts.ts";
import { ProjectLinkList } from "./ProjectLinkList.ts";
import type { ProjectSettingsClient } from "./ProjectSettingsClient.ts";

// CONSTANTS
export const KIND_FILTER_CHANGE = "kind-filter-change";
export const GAME_CHANGE = "game-change";
export const LINKS_CHANGE = "links-change";
export const LAYERS_CHANGE = "layers-change";
export const RUNTIME_OPTIONS_CHANGE = "runtime-options-change";
const kStaleSettings: ApiFailureCode = "stale-settings";

export interface SharedSections extends EventTarget {
  readonly layers: LayersSection;
  readonly runtimeOptions: RuntimeOptions;
}

export type ProjectSettingsSource = Pick<
  ProjectSettingsClient,
  "read" | "replace"
>;

export class StudioProjectSettings extends RemoteState {
  static async open(
    client: ProjectSettingsClient
  ): Promise<StudioProjectSettings> {
    const [rights, sections] = await Promise.all([
      client.rights(),
      client.sections()
    ]);

    return new StudioProjectSettings(client, rights, sections);
  }

  readonly rights: ProjectRights;
  readonly drafts: ProjectDrafts;

  #client: ProjectSettingsSource;
  #data: ProjectSettingsReply | null = null;
  #kindFilter: LiveSection<KindFilter>;
  #game: LiveSection<GameSection>;
  #links: LiveSection<ProjectLinkList>;
  #layers: LiveSection<LayersSection>;
  #runtimeOptions: LiveSection<RuntimeOptions>;
  #reading: Promise<boolean> | null = null;

  constructor(
    client: ProjectSettingsSource,
    rights: ProjectRights,
    sections: ProjectSectionsReply
  ) {
    super();
    this.#client = client;
    this.rights = rights;
    this.#kindFilter = new LiveSection(
      this,
      KIND_FILTER_CHANGE,
      KindFilter.from(sections.kindFilter)
    );
    this.#game = new LiveSection(this, GAME_CHANGE, sections.game);
    this.#links = new LiveSection(
      this,
      LINKS_CHANGE,
      ProjectLinkList.from(sections.links)
    );
    this.#layers = new LiveSection(this, LAYERS_CHANGE, sections.layers);
    this.#runtimeOptions = new LiveSection(
      this,
      RUNTIME_OPTIONS_CHANGE,
      sections.runtimeOptions
    );
    this.drafts = new ProjectDrafts(
      () => this.dispatchEvent(new Event(REMOTE_STATE_CHANGE))
    );
  }

  get data(): ProjectSettingsReply | null {
    return this.#data;
  }

  get kindFilter(): KindFilter {
    return this.#kindFilter.value;
  }

  get game(): GameSection {
    return this.#game.value;
  }

  get links(): ProjectLinkList {
    return this.#links.value;
  }

  get layers(): LayersSection {
    return this.#layers.value;
  }

  get runtimeOptions(): RuntimeOptions {
    return this.#runtimeOptions.value;
  }

  get canEdit(): boolean {
    return this.rights.allows("editSettings");
  }

  get conflict(): boolean {
    return this.errorCode === kStaleSettings;
  }

  load(): Promise<boolean> {
    this.#reading ??= this.#replace(() => this.#client.read()).finally(() => {
      this.#reading = null;
    });

    return this.#reading;
  }

  async save(): Promise<boolean> {
    const data = this.#data;
    if (data === null || !this.drafts.changed) {
      return false;
    }

    const saved = await this.#replace(() => this.#client.replace({
      revision: data.revision,
      sections: this.drafts.sections()
    }));
    if (saved) {
      this.discard();
    }

    return saved;
  }

  async overwrite(): Promise<boolean> {
    return await this.load() && this.save();
  }

  async reload(): Promise<void> {
    this.discard();
    await this.load();
  }

  discard(): void {
    this.drafts.discard();
    this.dispatchEvent(new Event(REMOTE_STATE_CHANGE));
  }

  async #replace(
    request: () => Promise<ProjectSettingsReply>
  ): Promise<boolean> {
    const data = await this.run(request, (reply) => {
      this.#data = reply;
      this.drafts.rebase(reply);
      this.#kindFilter.replace(KindFilter.from(reply.kindFilter));
      this.#game.replace(reply.game);
      this.#links.replace(ProjectLinkList.from(reply.links));
      this.#layers.replace(reply.layers);
      this.#runtimeOptions.replace(reply.runtimeOptions);
    });

    return data !== null;
  }
}
