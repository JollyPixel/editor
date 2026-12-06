// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { Username } from "@jolly-pixel/accounts";

// Import Internal Dependencies
import type { GitHubAccount } from "./helpers/FakeProviders.ts";
import {
  readPageContent,
  serveGate
} from "./helpers/gate.ts";
import {
  INVITED_PROJECT,
  OWNER
} from "./helpers/studio.ts";

// CONSTANTS
const kOctocat: GitHubAccount = {
  id: 583231,
  login: "octo cat!",
  emails: [
    { email: "Octo@Example.com", verified: true },
    { email: "old@example.com", verified: false }
  ]
};

describe("GateServer", () => {
  test("offers each provider and the local account, keeping the page asked for", async() => {
    await using gate = await serveGate("open", {
      footerLinks: [
        { label: "Terms of use", href: "/legal/terms.pdf" },
        { label: "Privacy & data", href: "https://example.com/privacy.pdf" }
      ]
    });

    const response = await gate.visitor().get("/_gate/?next=%2Fp%2Fdemo%2F");
    const page = await response.text();
    const { view, footerLinks } = readPageContent(page);

    assert.equal(response.status, 200);
    assert.match(
      response.headers.get("content-security-policy") ?? "",
      /default-src 'none'; script-src 'self'/
    );
    assert.match(page, /<title>Sign in - JollyPixel<\/title>/);
    assert.deepEqual(view, {
      kind: "landing",
      invited: false,
      providers: [
        { id: "github", label: "GitHub", href: "/_gate/github/start?next=%2Fp%2Fdemo%2F" },
        { id: "google", label: "Google", href: "/_gate/google/start?next=%2Fp%2Fdemo%2F" }
      ],
      localHref: "/_gate/local?next=%2Fp%2Fdemo%2F"
    });
    assert.deepEqual(footerLinks, [
      { label: "Terms of use", href: "/legal/terms.pdf" },
      { label: "Privacy & data", href: "https://example.com/privacy.pdf" }
    ]);
  });

  test("serves the page's built assets for a year, and nothing else", async() => {
    await using gate = await serveGate();
    const visitor = gate.visitor();

    const script = await visitor.get("/_gate/assets/gate.js");

    assert.equal(script.status, 200);
    assert.equal(script.headers.get("content-type"), "text/javascript; charset=utf-8");
    assert.match(script.headers.get("cache-control") ?? "", /immutable/);
    assert.match(await script.text(), /customElements\.define/);
    for (const pathname of ["/_gate/assets/missing.js", "/_gate/assets/..%2Findex.html"]) {
      assert.equal((await visitor.get(pathname)).status, 404, pathname);
    }
  });

  test("lets a local account through to a local page only", async() => {
    await using gate = await serveGate();

    for (const [next, location] of [
      ["/projects/", "/projects/"],
      ["//evil.example/", "/"],
      ["/\\evil.example/", "/"],
      ["https://evil.example/", "/"]
    ]) {
      const visitor = gate.visitor();
      const response = await visitor.get(`/_gate/local?next=${encodeURIComponent(next)}`);

      assert.equal(response.status, 303);
      assert.equal(response.headers.get("location"), location);
      assert.equal(visitor.cookies.get("jolly_gate"), "local");
    }
  });

  test("creates the account under the username a first-time GitHub user picks", async() => {
    await using gate = await serveGate();
    const visitor = gate.visitor();

    const form = await gate.signIn(visitor, "github", kOctocat, "/projects/");
    const page = await form.text();

    assert.equal(form.status, 200);
    assert.deepEqual(readPageContent(page).view, {
      kind: "username",
      provider: "GitHub",
      username: "octo-cat",
      error: null,
      action: "/_gate/username",
      minLength: Username.MIN_LENGTH,
      maxLength: Username.MAX_LENGTH
    });
    assert.equal(visitor.sessionCookie(), "");

    const created = await visitor.postUsername("Octo");

    assert.equal(created.status, 303);
    assert.equal(created.headers.get("location"), "/projects/");
    const me = await gate.me(visitor);
    assert.equal(me.status, 200);
    assert.equal((await me.json()).account.username, "Octo");
  });

  test("signs a returning person straight in, even toward a project the studio lacks", async() => {
    await using gate = await serveGate();
    const first = gate.visitor();
    await gate.signIn(first, "github", kOctocat);
    await first.postUsername("Octo");
    const firstId = (await (await gate.me(first)).json()).account.id;

    const visitor = gate.visitor();
    const response = await gate.signIn(visitor, "github", kOctocat, "/p/demo/");

    assert.equal(response.status, 200);
    assert.match(await response.text(), /http-equiv="refresh" content="0;url=\/p\/demo\/"/);
    assert.equal((await (await gate.me(visitor)).json()).account.id, firstId);
    const again = await gate.signIn(gate.visitor(), "github", kOctocat);
    assert.match(await again.text(), /http-equiv="refresh"/);
  });

  test("refuses a taken username, in any case, and keeps the choice open", async() => {
    await using gate = await serveGate();
    const visitor = gate.visitor();
    await gate.signIn(visitor, "github", kOctocat);

    for (const username of [OWNER.toLowerCase(), "x"]) {
      const refused = await visitor.postUsername(username);

      assert.ok(refused.status === 409 || refused.status === 400);
      const { view } = readPageContent(await refused.text());
      assert.ok(view.kind === "username" && view.error !== null, "explains the refusal");
      assert.equal(visitor.sessionCookie(), "");
    }
    assert.equal((await visitor.postUsername("Octo")).status, 303);
  });

  test("refuses a callback that does not answer the visitor's own sign-in", async() => {
    await using gate = await serveGate();
    const visitor = gate.visitor();
    const start = await visitor.get("/_gate/github/start");
    const callback = gate.providers.approve(start.headers.get("location") ?? "", kOctocat);
    const state = callback.searchParams.get("state") ?? "";
    const stranger = gate.visitor();

    assert.equal((await stranger.get(callback.pathname + callback.search)).status, 400);
    callback.searchParams.set("state", "forged");
    assert.equal((await visitor.get(callback.pathname + callback.search)).status, 400);
    callback.searchParams.set("state", state);
    assert.equal((await visitor.get(callback.pathname + callback.search)).status, 400);
    assert.equal(visitor.sessionCookie(), "");
  });

  test("refuses a Google ID token issued for another client or another sign-in", async() => {
    await using gate = await serveGate();

    for (const claims of [{ aud: "someone-else" }, { nonce: "replayed" }, { exp: 1 }]) {
      const visitor = gate.visitor();
      const response = await gate.signIn(visitor, "google", {
        sub: "google-1",
        given_name: "Ada",
        claims
      });

      assert.equal(response.status, 502);
      assert.equal(visitor.sessionCookie(), "");
    }
  });

  test("leaves a new person pending in a project that takes access requests", async() => {
    await using gate = await serveGate("request");
    const visitor = gate.visitor();
    await gate.signIn(visitor, "github", kOctocat);

    assert.equal((await visitor.postUsername("Octo")).status, 303);
    const me = await gate.me(visitor);
    assert.equal(me.status, 403);
    assert.equal((await me.json()).code, "account-pending");
  });

  test("creates no account for a new person in an invite-only project", async() => {
    await using gate = await serveGate("invite");
    const visitor = gate.visitor();
    await gate.signIn(visitor, "github", kOctocat);

    const refused = await visitor.postUsername("Octo");

    assert.equal(refused.status, 403);
    assert.match(await refused.text(), /Invitation required/);
    assert.equal((await gate.trustedSignIn("Octo")).status, 404);
  });

  test("lets a new person into an invite-only project through an invitation link, once", async() => {
    await using gate = await serveGate("invite");
    const next = `${INVITED_PROJECT}?invitation=${await gate.invite("spectator")}`;
    const visitor = gate.visitor();

    const landing = await visitor.get(`/_gate/?next=${encodeURIComponent(next)}`);
    assert.match(await landing.text(), /You are invited/);
    await gate.signIn(visitor, "github", kOctocat, next);
    const created = await visitor.postUsername("Octo");

    assert.equal(created.status, 303);
    assert.equal(created.headers.get("location"), next);
    assert.equal((await (await gate.me(visitor)).json()).account.role, "spectator");

    const late = gate.visitor();
    await gate.signIn(late, "github", { id: 1, login: "late", emails: [] }, next);
    const refused = await late.postUsername("Late");
    assert.equal(refused.status, 404);
    assert.match(await refused.text(), /Invitation unavailable/);
  });

  test("limits each client address behind the trusted proxy, with a page", async() => {
    await using gate = await serveGate("open", { requestsPerMinute: 2, trustProxy: "127.0.0.1" });
    function from(
      address: string
    ): RequestInit {
      return { headers: { "x-forwarded-for": address } };
    }

    for (let attempt = 0; attempt < 2; attempt++) {
      assert.equal((await fetch(new URL("/_gate/", gate.url), from("198.51.100.1"))).status, 200);
    }
    const refused = await fetch(new URL("/_gate/", gate.url), from("198.51.100.1"));

    assert.equal(refused.status, 429);
    assert.ok(refused.headers.has("retry-after"));
    assert.match(await refused.text(), /Too many requests/);
    assert.equal((await fetch(new URL("/_gate/", gate.url), from("198.51.100.2"))).status, 200);
  });

  test("refuses a username form sent from another site", async() => {
    await using gate = await serveGate();
    const visitor = gate.visitor();
    await gate.signIn(visitor, "github", kOctocat);

    const refused = await visitor.postUsername("Octo", "https://evil.example");

    assert.equal(refused.status, 403);
    assert.equal((await gate.trustedSignIn("Octo")).status, 404);
  });
});
