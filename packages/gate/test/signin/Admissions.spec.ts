// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Third-party Dependencies
import { Username } from "@jolly-pixel/accounts";

// Import Internal Dependencies
import { INVITED_PROJECT } from "../helpers/FakeWeb.ts";
import {
  OWNER,
  ServedGate,
  readPage
} from "../helpers/ServedGate.ts";

// CONSTANTS
const kOctocat = {
  id: 583231,
  login: "octo cat!",
  emails: [
    { email: "Octo@Example.com", verified: true },
    { email: "old@example.com", verified: false }
  ]
};
const kOctocatIdentity = { provider: "github", subject: "583231" };

describe("Admissions", { concurrency: true }, () => {
  test("creates the account under the username a new person picks, then signs them straight in", async() => {
    await using gate = await ServedGate.open();
    const visitor = gate.visitor();

    const form = await visitor.signIn("github", kOctocat, "/projects/");

    assert.equal(form.status, 200);
    assert.deepEqual(form.content.view, {
      kind: "username",
      provider: "GitHub",
      username: "octo-cat",
      error: null,
      action: "/_gate/username",
      minLength: Username.MIN_LENGTH,
      maxLength: Username.MAX_LENGTH
    });
    assert.equal((await visitor.me()).status, 401);

    const created = await visitor.postUsername("Octo");
    const { account } = await visitor.me();

    assert.equal(created.status, 303);
    assert.equal(created.headers.get("location"), "/projects/");
    assert.equal(account?.username, "Octo");
    assert.equal(visitor.cookies.has("jolly_gate_flow"), false);
    for (const next of ["/", "/p/missing/", `${INVITED_PROJECT}?invitation=revoked`]) {
      const returning = gate.visitor();
      const { status, content } = await returning.signIn("github", kOctocat, next);

      assert.equal(status, 200, next);
      assert.deepEqual(content.view, { kind: "relay", href: next });
      assert.deepEqual((await returning.me()).account, account);
    }
  });

  test("signs another provider into the one account its verified email is linked to", async() => {
    await using gate = await ServedGate.open();
    const visitor = gate.visitor();
    await visitor.signIn("github", kOctocat);
    await visitor.postUsername("Octo");

    for (const [provider, account, kind] of [
      ["google", { sub: "g1", email: "OCTO@example.com", email_verified: true }, "relay"],
      ["google", { sub: "g2", email: "octo@example.com", email_verified: false }, "username"],
      ["google", { sub: "g3", email: "old@example.com", email_verified: true }, "username"],
      ["github", { ...kOctocat, id: 2, emails: [{ email: "octo@example.com", verified: false }] }, "username"]
    ] as const) {
      const { content } = await gate.visitor().signIn(provider, account);

      assert.equal(content.view.kind, kind, JSON.stringify(account));
    }
    assert.equal(gate.identities.find({ provider: "google", subject: "g1" })?.username, "Octo");
  });

  test("suggests a username the studio accepts from the provider's profile, or nothing", async() => {
    await using gate = await ServedGate.open();

    for (const [profile, expected] of [
      [{ given_name: "octocat", email: "other@example.com", name: "Other" }, "octocat"],
      [{ email: "ada.l@example.com", name: "Other" }, "ada.l"],
      [{ name: "Ada Lovelace" }, "Ada-Lovelace"],
      [{ name: "  _-.José!" }, "José"],
      [{ name: "Ｆｕｌｌｗｉｄｔｈ" }, "Fullwidth"],
      [{ name: "x".repeat(40) }, "x".repeat(32)],
      [{ name: "a" }, ""],
      [{}, ""]
    ] as const) {
      const { content } = await gate.visitor().signIn("google", { sub: "g1", ...profile });

      assert.equal(content.view.kind === "username" && content.view.username, expected);
    }
  });

  test("forgets a link whose account is gone or now belongs to someone else", async() => {
    await using gate = await ServedGate.open();
    const visitor = gate.visitor();
    await visitor.signIn("github", kOctocat);
    await visitor.postUsername("Octo");

    for (const [id, username] of [[1, "Nobody"], [2, "Octo"]] as const) {
      const stale = { provider: "github", subject: String(id) };
      gate.identities.link(
        { ...stale, verifiedEmails: [], suggestedUsername: "" },
        { id: `stale-${id}`, username }
      );
      const { content } = await gate.visitor().signIn("github", { id, login: "stale" });

      assert.equal(content.view.kind, "username", username);
      assert.equal(gate.identities.find(stale), null);
    }
    assert.notEqual(gate.identities.find(kOctocatIdentity), null);
  });

  test("refuses a linked server owner, who signs in with a password", async() => {
    await using gate = await ServedGate.open();
    const visitor = gate.visitor();
    gate.identities.link(
      { ...kOctocatIdentity, verifiedEmails: [], suggestedUsername: "" },
      { id: "owner-id", username: OWNER }
    );

    const { status, html } = await visitor.signIn("github", kOctocat);

    assert.equal(status, 403);
    assert.match(html, /Use its JollyPixel password/);
    assert.equal((await visitor.me()).status, 401);
  });

  test("turns down an invalid or taken username and lets the person pick again", async() => {
    await using gate = await ServedGate.open();
    const visitor = gate.visitor();
    await visitor.signIn("github", kOctocat);

    for (const [username, expected, error] of [
      ["x", 400, /^Choose another username: .+\.$/],
      ["alice", 409, /^"alice" is taken/]
    ] as const) {
      const { status, content } = await readPage(await visitor.postUsername(username));

      assert.equal(status, expected);
      assert.ok(content.view.kind === "username");
      assert.equal(content.view.username, username);
      assert.match(content.view.error ?? "", error);
      assert.equal((await visitor.me()).status, 401);
    }
    assert.equal(gate.identities.find(kOctocatIdentity), null);
    assert.equal((await visitor.postUsername("Octo")).status, 303);
  });

  test("leaves a new person pending in a project that takes access requests", async() => {
    await using gate = await ServedGate.open("request");
    const visitor = gate.visitor();
    await visitor.signIn("github", kOctocat);

    assert.equal((await visitor.postUsername("Octo")).status, 303);
    const { status, code } = await visitor.me();
    assert.deepEqual([status, code], [403, "account-pending"]);
  });

  test("creates no account for a new person the project or the studio turns away", async() => {
    await using gate = await ServedGate.open("invite");
    const token = await gate.invite("member", "someone@example.org");

    for (const [next, expected, title] of [
      ["/", 403, "Invitation required"],
      [`${INVITED_PROJECT}?invitation=revoked`, 404, "Invitation unavailable"],
      [`${INVITED_PROJECT}?invitation=${token}`, 403, "Invitation refused"],
      ["/p/missing/", 404, "Project not found"],
      ["/p/garbled/", 502, "Sign-in failed"],
      ["/p/dropped/", 502, "Sign-in failed"]
    ] as const) {
      const visitor = gate.visitor();
      await visitor.signIn("github", kOctocat, next);
      const { status, content } = await readPage(await visitor.postUsername("Octo"));

      assert.equal(status, expected, next);
      assert.equal(content.view.kind === "message" && content.view.title, title);
      assert.equal(visitor.cookies.size, 0);
      assert.equal(gate.identities.find(kOctocatIdentity), null);
      assert.equal(await gate.hasAccount("Octo"), false);
    }
  });

  test("lets the person an invitation link was sent to into an invite-only project, once", async() => {
    await using gate = await ServedGate.open("invite");
    const token = await gate.invite("spectator", "octo@example.com");
    const next = `${INVITED_PROJECT}?invitation=${token}`;
    const visitor = gate.visitor();

    const landing = await visitor.get(`/_gate/?next=${encodeURIComponent(next)}`);
    assert.match(await landing.text(), /You are invited/);
    await visitor.signIn("github", kOctocat, next);
    const created = await visitor.postUsername("Octo");

    assert.equal(created.headers.get("location"), next);
    assert.equal((await visitor.me()).account?.role, "spectator");

    const late = gate.visitor();
    await late.signIn("github", { ...kOctocat, id: 1, emails: [] }, next);
    assert.equal((await late.postUsername("Late")).status, 404);
  });
});
