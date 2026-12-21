// Import Third-party Dependencies
import { parsePeerProfile } from "@jolly-pixel/network/client";
import { ColorSequence } from "@jolly-pixel/color";

// Import Internal Dependencies
import {
  Grid,
  PeerFrustum
} from "../../../src/index.ts";
import { PeerFrustumSync } from "../../../src/network/index.ts";
import { createExample } from "../../shared/example.ts";
import { PEER_FRUSTUM_ROOM } from "../../shared/rooms.ts";
import { Session } from "../../shared/session.ts";
import { freeFlyCamera } from "./free-fly-camera.ts";
import { createMirrorRoom } from "./mirror-room.ts";

// CONSTANTS
const kBackground = "#1e2a30";
const kRoomSize = 20;
const kPeerColors = ColorSequence.default;

const {
  scene,
  camera,
  pane,
  start
} = await createExample({
  title: "Peer Frustum (over network)",
  background: kBackground,
  camera: freeFlyCamera({ x: 0, y: 2, z: 8 })
});

scene.add(new Grid({
  extent: kRoomSize,
  followCamera: false,
  cell: { color: "#2a3439" },
  section: {
    size: 5,
    color: "#3a4750"
  },
  fade: {
    from: "origin",
    distance: kRoomSize * 0.6
  },
  axes: {
    show: false
  }
}));

const mirrorRoom = createMirrorRoom(camera, {
  size: kRoomSize,
  backdrop: kBackground
});
scene.add(mirrorRoom.group);

const session = await Session.join({
  roomName: PEER_FRUSTUM_ROOM,
  title: "Join peer frustum session",
  storageKey: "peer-frustum-demo:username"
});
const selfColor = kPeerColors.pick(session.peerId);

const peerFrustumSync = new PeerFrustumSync({
  room: session.room,
  parent: scene,
  color: (clientId, profile) => kPeerColors.pick(
    parsePeerProfile(profile).peerId ?? clientId
  )
});
peerFrustumSync.attach(camera);

const selfFrustum = new PeerFrustum({
  color: selfColor,
  displayName: session.username
});
mirrorRoom.showOnlyInMirrors(selfFrustum);
scene.add(selfFrustum);

const sessionFolder = pane.addFolder({ title: "Session" });
const presence = sessionFolder.addPresence();
sessionFolder
  .addButton({ title: "Change name" })
  .on("click", () => session.rename());
sessionFolder.addBinding(mirrorRoom.group, "visible", { label: "mirrors" });
sessionFolder.addSeparator();
sessionFolder.addMonitor(
  { controls: "click canvas, WASD + mouse to fly" },
  "controls"
);

function refreshSession(): void {
  peerFrustumSync.refreshColors();
  presence.update(session.presence(
    { color: selfColor },
    (clientId, { peerId }) => {
      return { color: kPeerColors.pick(peerId ?? clientId) };
    }
  ));
}

session.onPeersChange(refreshSession);
refreshSession();

start({
  update: () => {
    peerFrustumSync.update();
    selfFrustum.position.copy(camera.position);
    selfFrustum.quaternion.copy(camera.quaternion);
  }
});
