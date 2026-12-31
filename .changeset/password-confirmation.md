---
"@jolly-pixel/accounts": minor
"@jolly-pixel/desktop": patch
---

The studio asks for your password again before giving rights or deleting. Breaking: serve `POST confirm`, pass `confirm` to `AccountsRoster.join()`, and pass a confirm callback last to `AccountsRealm.invite()`, `Invitations.create()` and `AgentTokens.create()`.
