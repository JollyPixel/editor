// Import Internal Dependencies
import type { EnvironmentDocument } from "./EnvironmentDocument.ts";

export interface EnvironmentLease {
  readonly document: EnvironmentDocument;
  release(): void;
}

export type EnvironmentOpener<
  TLease extends EnvironmentLease = EnvironmentLease
> = (assetId: string) => TLease | null;

export type EnvironmentFollower<
  TLease extends EnvironmentLease = EnvironmentLease
> = (lease: TLease | null) => (() => void) | null;

export class EnvironmentLink<
  TLease extends EnvironmentLease = EnvironmentLease
> {
  #open: EnvironmentOpener<TLease>;
  #follow: EnvironmentFollower<TLease>;
  #assetId: string | null | undefined;
  #release: (() => void) | null = null;

  constructor(
    open: EnvironmentOpener<TLease>,
    follow: EnvironmentFollower<TLease>
  ) {
    this.#open = open;
    this.#follow = follow;
  }

  get assetId(): string | null {
    return this.#assetId ?? null;
  }

  link(
    assetId: string | null
  ): void {
    if (assetId === this.#assetId) {
      return;
    }

    this.#unlink();
    const lease = assetId === null ? null : this.#open(assetId);
    this.#assetId = lease === null ? null : assetId;
    const stop = this.#follow(lease);
    if (lease !== null) {
      this.#release = () => {
        stop?.();
        lease.release();
      };
    }
  }

  dispose(): void {
    this.#unlink();
  }

  #unlink(): void {
    this.#release?.();
    this.#release = null;
  }
}
