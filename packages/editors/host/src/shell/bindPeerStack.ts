// Import Third-party Dependencies
import {
  bindPresenceStack,
  type PeerListSource,
  type PresenceStack
} from "@jolly-pixel/ui";

// Import Internal Dependencies
import { AwaitedPerson } from "./AwaitedPerson.ts";
import { offerInEye } from "./offerInEye.ts";
import { PeerFollow } from "./PeerFollow.ts";

export interface PeerStackOptions {
  follow?: PeerFollow;
  awaited?: AwaitedPerson;
}

export function bindPeerStack(
  element: PresenceStack,
  source: PeerListSource,
  onSelect: (clientId: string) => void,
  options: PeerStackOptions = {}
): () => void {
  const {
    follow = PeerFollow.page,
    awaited = new AwaitedPerson()
  } = options;
  const joining = new AbortController();

  function arrive(): void {
    const person = awaited.arrival(source.peers);
    if (person !== null) {
      onSelect(person.clientId);
    }
  }

  const unbind = bindPresenceStack(element, source, onSelect);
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
