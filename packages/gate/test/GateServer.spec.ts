// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import type { GitHubAccount } from "./helpers/FakeProviders.ts";
import {
  INVITED_PROJECT,
  OWNER,
  serveGate
} from "./helpers/gate.ts";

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

    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-security-policy") ?? "", /default-src 'none'/);
    for (const href of [
      "/_gate/github/start?next=%2Fp%2Fdemo%2F",
      "/_gate/google/start?next=%2Fp%2Fdemo%2F",
      "/_gate/local?next=%2Fp%2Fdemo%2F"
    ]) {
      assert.ok(page.includes(`href="${href}"`), href);
    }
    assert.ok(page.includes(
      '<footer><a href="/legal/terms.pdf">Terms of use</a>' +
      '<a href="https://example.com/privacy.pdf">Privacy &amp; data</a></footer>'
    ));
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
    assert.ok(page.includes("value=\"octo-cat\""), "suggests a valid username");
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

  test("links a Google sign-in to the account holding the same verified email", async() => {
    await using gate = await serveGate();
    const first = gate.visitor();
    await gate.signIn(first, "github", kOctocat);
    await first.postUsername("Octo");

    const linked = gate.visitor();
    const response = await gate.signIn(linked, "google", {
      sub: "google-1",
      email: "octo@example.com",
      email_verified: true
    });

    assert.equal(response.status, 200);
    assert.equal((await (await gate.me(linked)).json()).account.username, "Octo");

    for (const email of ["octo@example.com", "old@example.com"]) {
      const stranger = gate.visitor();
      const unverified = await gate.signIn(stranger, "google", {
        sub: `google-${email}`,
        email,
        email_verified: email !== "octo@example.com"
      });

      assert.match(await unverified.text(), /Choose your username/);
      assert.equal(stranger.sessionCookie(), "");
    }
  });

  test("refuses a taken username, in any case, and keeps the choice open", async() => {
    await using gate = await serveGate();
    const visitor = gate.visitor();
    await gate.signIn(visitor, "github", kOctocat);

    for (const username of [OWNER.toLowerCase(), "x"]) {
      const refused = await visitor.postUsername(username);

      assert.ok(refused.status === 409 || refused.status === 400);
      assert.match(await refused.text(), /role="alert"/);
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

  test("creates no account for a project that does not exist", async() => {
    await using gate = await serveGate();
    const visitor = gate.visitor();
    await gate.signIn(visitor, "github", kOctocat, "/p/missing/");

    const refused = await visitor.postUsername("Octo");

    assert.equal(refused.status, 404);
    assert.match(await refused.text(), /Project not found/);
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

  test("keeps an email-bound invitation for the person whose provider vouches for that address", async() => {
    await using gate = await serveGate("invite");
    const next = `${INVITED_PROJECT}?invitation=${await gate.invite("member", "someone@example.org")}`;
    const visitor = gate.visitor();
    await gate.signIn(visitor, "github", kOctocat, next);

    const refused = await visitor.postUsername("Octo");

    assert.equal(refused.status, 403);
    assert.match(await refused.text(), /Invitation refused/);
    assert.equal((await gate.trustedSignIn("Octo")).status, 404);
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
