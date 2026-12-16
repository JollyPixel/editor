// Import Third-party Dependencies
import {
  KindFilter,
  type AuditSection,
  type GameSection,
  type LayersSection,
  type LoopSection,
  type PhysicsSection,
  type ProjectSettingsReply,
  type SnapshotSection,
  type SettingsSectionBody,
  type SettingsSectionName,
  type VoxelsSection
} from "@jolly-pixel/server";

// Import Internal Dependencies
import { AccessDraft } from "./AccessDraft.ts";
import { KindOptionsDraft } from "./KindOptionsDraft.ts";
import { ProjectLinkList } from "./ProjectLinkList.ts";
import { SectionDraft } from "./SectionDraft.ts";

interface DraftValues {
  kinds: KindOptionsDraft;
  access: AccessDraft;
  kindFilter: KindFilter;
  game: GameSection;
  physics: PhysicsSection;
  layers: LayersSection;
  loop: LoopSection;
  voxels: VoxelsSection;
  snapshot: SnapshotSection;
  audit: AuditSection;
  links: ProjectLinkList;
}

export type DraftValue<
  TName extends SettingsSectionName
> = DraftValues[TName];

type SectionDrafts = {
  readonly [TName in SettingsSectionName]: SectionDraft<TName, DraftValue<TName>>;
};

export type DraftBodies = {
  [TName in SettingsSectionName]: SettingsSectionBody<TName> | undefined;
};

export class ProjectDrafts {
  #drafts: SectionDrafts;

  constructor(
    changed: () => void
  ) {
    this.#drafts = {
      kinds: new SectionDraft({
        saved: (reply) => KindOptionsDraft.from(reply.kinds),
        body: (draft) => draft.toJSON()
      }, changed),
      access: new SectionDraft({
        saved: (reply) => (
          reply.access === undefined ? null : AccessDraft.from(reply.access)
        ),
        body: (draft) => draft.toChange()
      }, changed),
      kindFilter: new SectionDraft({
        saved: (reply) => KindFilter.from(reply.kindFilter),
        body: (draft) => draft.toJSON()
      }, changed),
      game: new SectionDraft({
        saved: (reply) => reply.game,
        body: (game) => game
      }, changed),
      physics: new SectionDraft({
        saved: (reply) => reply.physics,
        body: (physics) => physics
      }, changed),
      layers: new SectionDraft({
        saved: (reply) => reply.layers,
        body: (layers) => layers
      }, changed),
      loop: new SectionDraft({
        saved: (reply) => reply.loop,
        body: (loop) => loop
      }, changed),
      voxels: new SectionDraft({
        saved: (reply) => reply.voxels,
        body: (voxels) => voxels
      }, changed),
      snapshot: new SectionDraft({
        saved: (reply) => reply.snapshot,
        body: (snapshot) => snapshot
      }, changed),
      audit: new SectionDraft({
        saved: (reply) => reply.audit,
        body: (audit) => audit
      }, changed),
      links: new SectionDraft({
        saved: (reply) => ProjectLinkList.from(reply.links),
        body: (links) => links.toJSON()
      }, changed)
    };
  }

  get changed(): boolean {
    return Object.values(this.#drafts).some((draft) => draft.changed);
  }

  section<TName extends SettingsSectionName>(
    name: TName
  ): SectionDraft<TName, DraftValue<TName>> {
    return this.#drafts[name];
  }

  changedIn(
    sections: Iterable<SettingsSectionName>
  ): boolean {
    return Array.from(sections).some((name) => this.#drafts[name].changed);
  }

  edit<TName extends SettingsSectionName>(
    name: TName,
    value: DraftValue<TName>
  ): void {
    this.section(name).edit(value);
  }

  rebase(
    reply: ProjectSettingsReply
  ): void {
    for (const draft of Object.values(this.#drafts)) {
      draft.rebase(reply);
    }
  }

  sections(): DraftBodies {
    const drafts = this.#drafts;

    return {
      kinds: drafts.kinds.body(),
      access: drafts.access.body(),
      kindFilter: drafts.kindFilter.body(),
      game: drafts.game.body(),
      physics: drafts.physics.body(),
      layers: drafts.layers.body(),
      loop: drafts.loop.body(),
      voxels: drafts.voxels.body(),
      snapshot: drafts.snapshot.body(),
      audit: drafts.audit.body(),
      links: drafts.links.body()
    };
  }

  discard(): void {
    for (const draft of Object.values(this.#drafts)) {
      draft.discard();
    }
  }
}
