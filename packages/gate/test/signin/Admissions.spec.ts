// Import Node.js Dependencies
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import {
  Admissions,
  IdentityStore,
  NextPath,
  StudioSignIn,
  type ExternalIdentity
} from "../../src/index.ts";
import {
  INVITED_PROJECT,
  OWNER,
  TRUSTED_SECRET,
  serveStudio
} from "../helpers/studio.ts";

// CONSTANTS
const kOcto = identity("github", "583231", ["octo@example.com"]);

function identity(
  provider: string,
  subject: string,
  verifiedEmails: string[] = []
): ExternalIdentity {
  return {
    provider,
    subject,
    verifiedEmails,
    suggestedUsername: "octo cat!"
  };
}

describe("Admissions", () => {
  test("asks a new person for a username, then signs them in under it from then on", async() => {
    await using studio = await serveStudio();
    using identities = await IdentityStore.open();
    const admissions = new Admissions({ studio: studio.signIn, identities });

    assert.deepEqual(await admissions.admit(kOcto, NextPath.HOME), {
      kind: "username-needed",
      suggestion: "octo-cat"
    });
    assert.equal((await admissions.choose(kOcto, "Octo", NextPath.HOME)).kind, "signed-in");
    assert.equal(identities.find(kOcto)?.username, "Octo");
    assert.equal((await admissions.admit(kOcto, NextPath.HOME)).kind, "signed-in");
  });

  test("signs another provider into the one account its verified email is linked to", async() => {
    await using studio = await serveStudio();
    using identities = await IdentityStore.open();
    const admissions = new Admissions({ studio: studio.signIn, identities });
    await admissions.choose(kOcto, "Octo", NextPath.HOME);
    const google = identity("google", "google-1", ["octo@example.com"]);

    assert.equal((await admissions.admit(google, NextPath.HOME)).kind, "signed-in");
    assert.equal(identities.find(google)?.username, "Octo");
    assert.equal(
      (await admissions.admit(identity("google", "google-2"), NextPath.HOME)).kind,
      "username-needed"
    );
  });

  test("forgets a link whose account is gone or now belongs to someone else", async() => {
    await using studio = await serveStudio();
    using identities = await IdentityStore.open();
    const admissions = new Admissions({ studio: studio.signIn, identities });
    await admissions.choose(kOcto, "Octo", NextPath.HOME);
    const gone = identity("github", "gone");
    const renamed = identity("github", "renamed");
    identities.link(gone, { id: "gone-id", username: "Nobody" });
    identities.link(renamed, { id: "renamed-id", username: "Octo" });

    for (const stale of [gone, renamed]) {
      assert.equal((await admissions.admit(stale, NextPath.HOME)).kind, "username-needed");
      assert.equal(identities.find(stale), null);
    }
    assert.notEqual(identities.find(kOcto), null);
  });

  test("keeps a returning person signed in to the studio when their project refuses them", async() => {
    await using studio = await serveStudio();
    using identities = await IdentityStore.open();
    const admissions = new Admissions({ studio: studio.signIn, identities });
    await admissions.choose(kOcto, "Octo", NextPath.HOME);

    for (const next of ["/p/missing/", `${INVITED_PROJECT}?invitation=revoked`]) {
      assert.equal((await admissions.admit(kOcto, NextPath.parse(next))).kind, "signed-in", next);
    }
  });

  test("refuses a linked server owner, who signs in with a password", async() => {
    await using studio = await serveStudio();
    using identities = await IdentityStore.open();
    const admissions = new Admissions({ studio: studio.signIn, identities });
    identities.link(kOcto, { id: "owner-id", username: OWNER });

    assert.deepEqual(await admissions.admit(kOcto, NextPath.HOME), {
      kind: "refused",
      refusal: "password-only"
    });
  });

  test("turns down an invalid or taken username and lets the person pick again", async() => {
    await using studio = await serveStudio();
    using identities = await IdentityStore.open();
    const admissions = new Admissions({ studio: studio.signIn, identities });

    assert.equal((await admissions.choose(kOcto, "x", NextPath.HOME)).kind, "username-invalid");
    assert.deepEqual(await admissions.choose(kOcto, OWNER.toLowerCase(), NextPath.HOME), {
      kind: "username-taken",
      username: OWNER.toLowerCase()
    });
    assert.equal(identities.find(kOcto), null);
  });

  test("creates no account for a project that does not exist or wants an invitation", async() => {
    {
      await using studio = await serveStudio();
      using identities = await IdentityStore.open();
      const admissions = new Admissions({ studio: studio.signIn, identities });

      assert.deepEqual(await admissions.choose(kOcto, "Octo", NextPath.parse("/p/missing/")), {
        kind: "refused",
        refusal: "project-not-found"
      });
      assert.equal((await studio.trustedSignIn("Octo")).status, 404);
    }
    {
      await using studio = await serveStudio("invite");
      using identities = await IdentityStore.open();
      const admissions = new Admissions({ studio: studio.signIn, identities });

      assert.deepEqual(await admissions.choose(kOcto, "Octo", NextPath.HOME), {
        kind: "refused",
        refusal: "invitation-required"
      });
      assert.equal(identities.find(kOcto), null);
    }
  });

  test("keeps an email-bound invitation for the person whose provider vouches for that address", async() => {
    await using studio = await serveStudio("invite");
    using identities = await IdentityStore.open();
    const admissions = new Admissions({ studio: studio.signIn, identities });
    const token = await studio.invite("member", "someone@example.org");
    const next = NextPath.parse(`${INVITED_PROJECT}?invitation=${token}`);

    assert.deepEqual(await admissions.choose(kOcto, "Octo", next), {
      kind: "refused",
      refusal: "invitation-refused"
    });
    assert.equal((await studio.trustedSignIn("Octo")).status, 404);
    const invited = identity("google", "someone", ["someone@example.org"]);
    assert.equal((await admissions.choose(invited, "Someone", next)).kind, "signed-in");
  });

  test("refuses as unavailable when the studio does not answer", async() => {
    using identities = await IdentityStore.open();
    const admissions = new Admissions({
      studio: new StudioSignIn({
        studioUrl: new URL("http://127.0.0.1:1/"),
        secret: TRUSTED_SECRET,
        publicUrl: new URL("http://studio.test/")
      }),
      identities
    });

    assert.deepEqual(await admissions.choose(kOcto, "Octo", NextPath.HOME), {
      kind: "refused",
      refusal: "unavailable"
    });
  });
});
