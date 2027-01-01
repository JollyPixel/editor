// Import Third-party Dependencies
import {
  bindPresenceStack,
  type PeerListSource,
  type PresenceStack
} from "@jolly-pixel/ui";
import {
  personKey,
  PeerFollow,
  PeopleFilter,
  VisiblePeers
} from "@jolly-pixel/ui/network";

// Import Internal Dependencies
import { AwaitedArrival } from "./AwaitedArrival.ts";
import { offerInEye } from "./offerInEye.ts";

// CONSTANTS
const kJoinPatienceMs = 30_000;

export interface PeerStackOptions {
  follow?: PeerFollow;
  people?: PeopleFilter;
}

export function bindPeerStack(
  element: PresenceStack,
  source: PeerListSource,
  onSelect: (clientId: string) => void,
  options: PeerStackOptions = {}
): () => void {
  const { follow = PeerFollow.page, people } = options;
  const awaited = new AwaitedArrival(kJoinPatienceMs);
  const joining = new AbortController();

  function arrive(): void {
    const person = awaited.arrival((personId) => source.peers.find(
      (peer) => peer.self !== true && personKey(peer) === personId
    ));
    if (person !== null) {
      onSelect(person.clientId);
    }
  }

  const unbind = bindPresenceStack(
    element,
    new VisiblePeers(source, people),
    onSelect
  );
  const unsubscribe = source.subscribe("peersChange", arrive);
  follow.onJoin((personId) => {
    awaited.await(personId);
    arrive();
  }, joining.signal);
  const withdrawInEye = offerInEye(element, source, follow);

  return () => {
    joining.abort();
    withdrawInEye();
    unsubscribe();
    unbind();
  };
}
