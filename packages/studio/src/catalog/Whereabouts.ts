// Import Third-party Dependencies
import type { OpenAssets } from "@jolly-pixel/server";
import type { PresencePeer } from "@jolly-pixel/ui";
import { personKey } from "@jolly-pixel/ui/network";

export class Whereabouts {
  readonly personId: string;
  readonly peer: PresencePeer;
  readonly open: readonly string[];
  readonly active: string | null;
  readonly place: string | null;
  readonly section: string | null;
  readonly watching: string | null;
  readonly dismissed: readonly string[];

  constructor(
    peer: PresencePeer,
    connections: Iterable<OpenAssets>
  ) {
    const latestFirst = [...connections].sort(
      (left, right) => (right.activeAt ?? 0) - (left.activeAt ?? 0)
    );
    const latest = latestFirst.at(0);

    this.personId = personKey(peer);
    this.peer = peer;
    this.open = [...new Set(latestFirst.flatMap(
      ({ open, focused }) => (focused === null ? open : [...open, focused])
    ))];
    this.active = latest?.focused ?? null;
    this.place = latest?.place ?? null;
    this.section = latest?.section ?? null;
    this.watching = latest?.watching ?? null;
    this.dismissed = [...new Set(latestFirst.flatMap(
      (connection) => connection.dismissed ?? []
    ))];
  }
}
