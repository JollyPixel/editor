---
"@jolly-pixel/accounts": minor
---

Add `Accounts.owner()`, `createOwner(body)` and `openSession(accountId, secure)` so an app hosting its own server can create the owner and sign it in without HTTP registration, plus `newCredentialsBody` for a new account's credentials.
