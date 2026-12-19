---
"@jolly-pixel/network": minor
"@jolly-pixel/desktop": patch
---

`WebsocketTransport` now applies its compression `threshold`, 1024 bytes by default, so busy rooms no longer stall. A `CommandReconciler`'s `keys` must depend only on the command body, and `ServerConnection.receive` may return nothing: `await` it instead of chaining `.then`.
