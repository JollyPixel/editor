Sign-in portal that lets people into a studio with their GitHub or Google account

## 📌 About

The gate is a small server that runs next to a hosted studio, behind the same
reverse proxy. It shows the sign-in page, sends people to GitHub or Google,
then opens their studio session through the studio's trusted sign-in route,
`POST /api/accounts/trusted`. The studio itself never talks to a provider.

Local accounts keep working: the sign-in page links to the studio's own
username and password form.

## 💃 Getting Started

This workspace-private package is never published.

Write a `.env` file in `packages/gate/`, with at least one provider:

```ini
JOLLY_GATE_PUBLIC_URL=https://studio.example.com
JOLLY_TRUSTED_SIGN_IN_SECRET=<the studio's secret>

JOLLY_GATE_GITHUB_CLIENT_ID=<id>
JOLLY_GATE_GITHUB_CLIENT_SECRET=<secret>
```

Then build the pages and start the gate:

```bash
$ pnpm --filter @jolly-pixel/gate build
$ pnpm --filter @jolly-pixel/gate start
```

## 📚 Documentation

- [Hosting](./docs/hosting.md): environment variables, provider apps and the
  reverse proxy.
- [Sign-in](./docs/sign-in.md): who gets in, invitation links and security.

## ✨ Contributors guide

Read the [contributing guide][contributing] before submitting a change.

Run these commands from the monorepo root:

```bash
$ pnpm --filter @jolly-pixel/gate test
$ pnpm --filter @jolly-pixel/gate lint
$ pnpm --filter @jolly-pixel/gate dev
```

`dev` serves the pages alone at `http://localhost:5173/_gate/`, with sample
content and a bar to switch between them (`?view=username-taken`).

> [!CAUTION]
> Include tests when adding a feature or fixing a bug.

## 📃 License

MIT

<!-- Reference-style links -->

[contributing]: ../../CONTRIBUTING.md
