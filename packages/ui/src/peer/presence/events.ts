// Import Internal Dependencies
import { emitComposedEvent } from "../../core/events.ts";

export interface JollyPeerSelectDetail {
  clientId: string;
}

export interface JollyPeerContextRequestDetail {
  clientId: string;
  x: number;
  y: number;
}

export interface PeerEventMap {
  "jolly-peer-select": JollyPeerSelectDetail;
  "jolly-peer-context-request": JollyPeerContextRequestDetail;
}

export function emitPeerEvent<KName extends keyof PeerEventMap>(
  target: EventTarget,
  name: KName,
  detail: PeerEventMap[KName]
): void {
  emitComposedEvent(target, name, detail);
}

declare global {
  interface HTMLElementEventMap {
    "jolly-peer-select": CustomEvent<JollyPeerSelectDetail>;
    "jolly-peer-context-request": CustomEvent<JollyPeerContextRequestDetail>;
  }
}
