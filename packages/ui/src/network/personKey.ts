// Import Internal Dependencies
import type { PresencePeer } from "../peer/PresencePeer.ts";

export function personKey(
  peer: Pick<PresencePeer, "clientId" | "peerId">
): string {
  return peer.peerId ?? peer.clientId;
}
