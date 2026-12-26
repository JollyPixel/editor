// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { CLIENT } from "./helpers/FakeWeb.ts";
import {
  ServedGate,
  readPage
} from "./helpers/ServedGate.ts";

// CONSTANTS
const kOctocat = { id: 583231, login: "octocat" };

describe("GateServer", { concurrency: true }, () => {
  test("offers each provider and the local account, keeping the page asked for", async() => {
    const footerLinks = [{ label: "Privacy & data", href: "https://example.com/privacy.pdf" }];
    await using gate = await ServedGate.open("open", { footerLinks });

    const response = await gate.visitor().get("/_gate/?next=%2Fp%2Fdemo%2F");
    const { status, html, content } = await readPage(response);

    assert.equal(status, 200);
    assert.match(
      response.headers.get("content-security-policy") ?? "",
      /default-src 'none'; script-src 'self'.*frame-ancestors 'none'/
    );
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.match(html, /<title>Sign in - JollyPixel<\/title>/);
    assert.match(html, /<script type="module" src="\/_gate\/assets\/gate\.js"><\/script>/);
    assert.deepEqual(content, {
      view: {
        kind: "landing",
        invited: false,
        providers: [
          { id: "github", label: "GitHub", href: "/_gate/github/start?next=%2Fp%2Fdemo%2F" },
          { id: "google", label: "Google", href: "/_gate/google/start?next=%2Fp%2Fdemo%2F" }
        ],
        localHref: "/_gate/local?next=%2Fp%2Fdemo%2F"
      },
      footerLinks
    });
  });

  test("serves the page's built assets for a year, and nothing else", async() => {
    await using gate = await ServedGate.open();
    const visitor = gate.visitor();

    const script = await visitor.get("/_gate/assets/gate.js");

    assert.equal(script.status, 200);
    assert.equal(script.headers.get("content-type"), "text/javascript; charset=utf-8");
    assert.equal(script.headers.get("x-content-type-options"), "nosniff");
    assert.match(script.headers.get("cache-control") ?? "", /immutable/);
    assert.match(await script.text(), /customElements\.define/);
    for (const name of ["missing.js", "index.html", "..%2Findex.html"]) {
      assert.equal((await visitor.get(`/_gate/assets/${name}`)).status, 404, name);
    }
  });

  test("lets a local account through to a local page only", async() => {
    await using gate = await ServedGate.open();

    for (const [next, location] of [["/projects/", "/projects/"], ["//evil.example/", "/"]]) {
      const response = await gate.visitor().get(`/_gate/local?next=${encodeURIComponent(next)}`);

      assert.equal(response.status, 303);
      assert.equal(response.headers.get("location"), location);
      assert.deepEqual(response.headers.getSetCookie(), [
        "jolly_gate=local; Max-Age=900; Path=/; HttpOnly; SameSite=Lax"
      ]);
    }
  });

  test("sends Secure cookies over https, the sign-in's for as long as it may last", async() => {
    await using gate = await ServedGate.open("open", {
      publicUrl: new URL("https://studio.test/"),
      flowTimeout: 90_000
    });
    const visitor = gate.visitor();

    const [flow] = (await visitor.get("/_gate/github/start")).headers.getSetCookie();
    await visitor.signIn("github", kOctocat);
    const cookies = (await visitor.postUsername("Octo")).headers.getSetCookie();

    assert.match(flow, /^jolly_gate_flow=[^;]+; Max-Age=90; Path=\/_gate\/; HttpOnly; Secure; SameSite=Lax$/);
    assert.equal(cookies.length, 2);
    assert.ok(cookies.every((cookie) => cookie.includes("; Secure")), cookies.join("\n"));
  });

  test("refuses a callback that does not answer the visitor's own sign-in", async() => {
    await using gate = await ServedGate.open();

    for (const [name, change] of [
      ["another provider", (url: URL) => url.pathname.replace("github", "google") + url.search],
      ["forged state", (url: URL) => `${url.pathname}?code=${url.searchParams.get("code")}&state=forged`]
    ] as const) {
      const visitor = gate.visitor();
      const callback = await visitor.approve("github", kOctocat);
      const genuine = callback.pathname + callback.search;
      const cookie = `jolly_gate_flow=${visitor.cookies.get("jolly_gate_flow")}`;

      assert.equal((await gate.visitor().get(genuine)).status, 400, `${name}: stranger`);
      assert.equal((await visitor.get(change(callback))).status, 400, name);
      const replay = await gate.visitor().get(genuine, { headers: { cookie } });
      assert.equal(replay.status, 400, `${name}: replay`);
    }
  });

  test("explains a sign-in that the visitor or the provider did not complete", async() => {
    await using gate = await ServedGate.open();

    for (const provider of ["github", "google"] as const) {
      for (const [code, status, title] of [
        ["", 400, "Sign-in cancelled"],
        ["forged", 502, "Sign-in failed"],
        ["dropped", 502, "Sign-in failed"]
      ] as const) {
        const visitor = gate.visitor();
        const callback = await visitor.approve(provider, kOctocat, "/projects/");
        callback.searchParams.set("code", code);

        const page = await readPage(await visitor.get(callback.pathname + callback.search));

        assert.equal(page.status, status, `${provider} ${code}`);
        assert.ok(page.content.view.kind === "message");
        assert.equal(page.content.view.title, title);
        assert.match(page.content.view.message, /^(GitHub|Google) did not confirm who you are/);
        assert.equal(page.content.view.backHref, "/_gate/?next=%2Fprojects%2F");
      }
    }
    assert.equal((await gate.visitor().get("/_gate/gitlab/start")).status, 404);
  });

  test("accepts only a Google ID token issued for this client and this sign-in", async() => {
    await using gate = await ServedGate.open();

    for (const [claims, status] of [
      [{ aud: ["someone-else", CLIENT.clientId] }, 200],
      [{ aud: "someone-else" }, 502],
      [{ iss: "https://evil.example" }, 502],
      [{ nonce: "replayed" }, 502],
      [{ exp: 1 }, 502],
      [{ sub: "" }, 502]
    ] as const) {
      const page = await gate.visitor().signIn("google", { sub: "google-1", ...claims });

      assert.equal(page.status, status, JSON.stringify(claims));
    }
  });

  test("answers an unexpected failure with a page that keeps its details to itself", async() => {
    await using gate = await ServedGate.open();
    gate.identities.close();

    const { status, html } = await gate.visitor().signIn("github", kOctocat);

    assert.equal(status, 502);
    assert.match(html, /The studio could not sign you in/);
    assert.doesNotMatch(html, /database/u);
  });

  test("refuses a username form that is foreign, oversized or without a sign-in", async() => {
    await using gate = await ServedGate.open();
    const visitor = gate.visitor();
    await visitor.signIn("github", kOctocat);

    assert.equal((await visitor.postUsername("Octo", "https://evil.example")).status, 403);
    assert.equal((await visitor.postUsername("o".repeat(5000))).status, 413);
    assert.equal((await gate.visitor().postUsername("Octo")).status, 400);
    assert.equal(await gate.hasAccount("Octo"), false);
    assert.equal((await visitor.postUsername("Octo")).status, 303);
  });

  test("limits each client address behind the trusted proxy, with a page", async() => {
    await using gate = await ServedGate.open("open", {
      requestsPerMinute: 2,
      trustProxy: "127.0.0.1"
    });
    const visitor = gate.visitor();
    const from = { headers: { "x-forwarded-for": "198.51.100.1" } };
    const other = { headers: { "x-forwarded-for": "198.51.100.2" } };

    assert.equal((await visitor.get("/_gate/", from)).status, 200);
    assert.equal((await visitor.get("/_gate/", from)).status, 200);
    const refused = await visitor.get("/_gate/", from);

    assert.equal(refused.status, 429);
    assert.ok(refused.headers.has("retry-after"));
    assert.match(await refused.text(), /Too many requests/);
    assert.equal((await visitor.get("/_gate/", other)).status, 200);
  });
});
