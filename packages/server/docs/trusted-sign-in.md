# Trusted sign-in

`POST /api/accounts/trusted` lets a trusted host, such as an identity portal,
open sessions without a password. The route exists only when
`trustedSignInSecret` is set, to 32 characters or more.

> [!WARNING]
> Refuse `/api/accounts/trusted` and `/p/*/api/accounts/trusted` from outside at
> the reverse proxy. Only the trusted host should know the secret.

The accounts it creates have no password, so the studio never asks them to
[confirm a change](./access.md#password-confirmation) with one.

## Request

The host sends `Authorization: Bearer <secret>` and a JSON body:

```ts
interface ProjectTrustedSignInBody {
  username: string;
  create?: boolean; // false
  invitation?: { // project route only
    token: string;
    emails?: string[]; // addresses the identity provider vouches for
  };
}
```

- `/api/accounts/trusted` signs the account in, without joining a project.
- `/p/<slug>/api/accounts/trusted` also brings it into the project: with the
  invitation's role when there is one, otherwise through the join mode.
- A server hosting a single project has only the project route, at
  `/api/accounts/trusted`.
- An invitation works whatever the join mode and is then spent. A member keeps
  its role, and the link stays usable.

## Reply

The reply sets the session cookie and carries `{ status, created, account }`:

- 200: signed in.
- 201: the account was created.
- 202: `status` is `"pending"`, the access request awaits an admin.

Forward its `Set-Cookie` header to the browser. For a `Secure` cookie, send
`X-Forwarded-Proto: https` from an address listed in `trustProxy`.

## Refusals

- 401 `unauthenticated`: the secret is missing or wrong.
- 403 `refused`: the account has a password, or owns the server. The secret
  never opens an account protected by a password.
- 403 `invitation-required`: `create` on an invite-only project, without an
  invitation.
- 403 `invitation-refused`: the link is bound to an address not in `emails`.
- 404 `not-found`: no account has this name, and `create` is not set.
- 404 `invitation-not-found`: the link is unknown, spent or expired.
- 409 `username-taken`: `create` with a name already in use.
- 409 `refused`: the server has no owner yet.
