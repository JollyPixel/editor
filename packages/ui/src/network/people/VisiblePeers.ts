// Import Internal Dependencies
import type { PeerListSource } from "../../peer/presence/bindPresenceStack.ts";
import type { PresencePeer } from "../../peer/PresencePeer.ts";
import { PeopleFilter } from "./PeopleFilter.ts";

export class VisiblePeers implements PeerListSource {
  #source: PeerListSource;
  #filter: PeopleFilter;

  constructor(
    source: PeerListSource,
    filter = PeopleFilter.page
  ) {
    this.#source = source;
    this.#filter = filter;
  }

  get peers(): readonly PresencePeer[] {
    return this.#source.peers.filter((peer) => this.#filter.shows(peer));
  }

  subscribe(
    event: "peersChange",
    listener: (peers: readonly PresencePeer[]) => void
  ): () => void {
    const watching = new AbortController();
    const publish = (): void => listener(this.peers);
    const unsubscribe = this.#source.subscribe(event, publish);
    this.#filter.watch(publish, watching.signal);

    return () => {
      watching.abort();
      unsubscribe();
    };
  }
}
