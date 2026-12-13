---
"@jolly-pixel/network": minor
"@jolly-pixel/three": minor
"@jolly-pixel/desktop": patch
---

Peers no longer see a frozen copy of someone who reconnected or left. `PresenceChannel` gains `withdraw()`, and `PeerFrustumSync` gains `sharing`, turned off while an editor is hidden so its camera disappears for others.
