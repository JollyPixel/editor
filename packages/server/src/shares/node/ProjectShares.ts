// Import Third-party Dependencies
import {
  GUEST_ROLE,
  type Member,
  type ShareLink
} from "@jolly-pixel/accounts";
import type { AccountsRealm } from "@jolly-pixel/accounts/node";
import {
  AssetRoom,
  type AssetKind
} from "@jolly-pixel/asset";
import {
  CATALOG_VIEW_ROOM,
  UnknownAssetError
} from "@jolly-pixel/asset-server";
import type { PeerIdentity } from "@jolly-pixel/network";

// Import Internal Dependencies
import type { ShareLifetime } from "../ShareLifetime.ts";
import type { Project } from "../../project/node/Project.ts";

export interface SharedCatalog {
  record(
    assetId: string
  ): { readonly kind: AssetKind; } | undefined;
  reachableFrom(
    assetId: string
  ): ReadonlySet<string>;
}

export interface SharedAsset {
  readonly assetId: string;
  readonly kind: string;
}

export interface ProjectSharesOptions {
  realm: AccountsRealm;
  project: Pick<Project, "access">;
  catalog: SharedCatalog;
}

export class ProjectShares {
  #realm: AccountsRealm;
  #project: Pick<Project, "access">;
  #catalog: SharedCatalog;

  constructor(
    options: ProjectSharesOptions
  ) {
    this.#realm = options.realm;
    this.#project = options.project;
    this.#catalog = options.catalog;
  }

  list(
    account: Member
  ): ShareLink[] {
    return this.#realm.shareLinks.visibleTo(account.id);
  }

  create(
    account: Member,
    assetId: string,
    lifetime: ShareLifetime
  ): ShareLink {
    const { access } = this.#project;
    access.projectRights(account.role).require("share");
    const record = this.#catalog.record(assetId);
    if (
      record === undefined ||
      !access.opens(account.role, new AssetRoom(record.kind, assetId).toString())
    ) {
      throw new UnknownAssetError(assetId);
    }

    return this.#realm.shareLinks.create({
      assetId,
      createdBy: account.id,
      expiresAt: lifetime.expiresAt(Date.now())
    });
  }

  revoke(
    account: Member,
    linkId: string
  ): void {
    this.#realm.shareLinks.revoke(account.id, linkId);
  }

  opened(
    token: string
  ): SharedAsset | null {
    return this.#shared(this.#realm.shareLinks.find(token));
  }

  scope(
    identity: PeerIdentity
  ): string | null {
    if (identity.role !== GUEST_ROLE) {
      return null;
    }

    return this.#shared(
      this.#realm.shareLinks.bySubject(identity.subject)
    )?.assetId ?? null;
  }

  admits(
    identity: PeerIdentity,
    room: string
  ): boolean {
    if (identity.role !== GUEST_ROLE) {
      return true;
    }

    const link = this.#realm.shareLinks.bySubject(identity.subject);
    if (link === null || this.#shared(link) === null) {
      return false;
    }
    if (room === CATALOG_VIEW_ROOM) {
      return true;
    }

    const assetRoom = AssetRoom.parse(room);

    return assetRoom !== null &&
      this.#creatorOpens(link, room) &&
      this.#catalog.reachableFrom(link.assetId).has(assetRoom.assetId.value);
  }

  #shared(
    link: ShareLink | null
  ): SharedAsset | null {
    if (link === null) {
      return null;
    }
    const { assetId } = link;
    const record = this.#catalog.record(assetId);
    if (
      record === undefined ||
      !this.#creatorOpens(link, new AssetRoom(record.kind, assetId).toString())
    ) {
      return null;
    }

    return {
      assetId,
      kind: record.kind.value
    };
  }

  #creatorOpens(
    link: ShareLink,
    room: string
  ): boolean {
    const creator = this.#realm.member(link.createdBy);
    const { access } = this.#project;

    return creator !== null &&
      access.projectRights(creator.role).allows("share") &&
      access.opens(creator.role, room);
  }
}
