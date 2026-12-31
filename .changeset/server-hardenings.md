---
"@jolly-pixel/accounts": minor
"@jolly-pixel/network": minor
"@jolly-pixel/desktop": patch
---

A refused WebSocket client can no longer crash the server, sign-in limits count an IPv6 /64 as one address, and share links follow their creator's role. Add `restricted` to `WebsocketTransport` and `AccountsRealm.revokeHolders(role)`.
