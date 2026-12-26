// Import Node.js Dependencies
import path from "node:path";
import {
  describe,
  test
} from "node:test";
import assert from "node:assert/strict";

// Import Internal Dependencies
import { GateSettings } from "../src/index.ts";

// CONSTANTS
const kRequired = {
  JOLLY_GATE_PUBLIC_URL: "https://studio.example.com/ignored/path",
  JOLLY_TRUSTED_SIGN_IN_SECRET: "s".repeat(32)
};

describe("GateSettings", () => {
  test("defaults to the loopback interface, the local studio and no provider", () => {
    const settings = GateSettings.parse({ ...kRequired, JOLLY_GATE_GITHUB_CLIENT_ID: "" });

    assert.deepEqual(
      [settings.host, settings.port, settings.studioUrl.href, settings.publicUrl.href],
      ["127.0.0.1", 3100, "http://127.0.0.1:3000/", "https://studio.example.com/"]
    );
    assert.equal(settings.database("/srv"), path.resolve("/srv", "gate/identities.db"));
    assert.deepEqual([...settings.providers()], []);
    assert.deepEqual(settings.footerLinks, []);
    assert.equal(settings.trustProxy, false);
  });

  test("trusts the proxies JOLLY_GATE_TRUST_PROXY names, or all of them", () => {
    for (const [value, trustProxy] of [
      ["true", true],
      ["127.0.0.1, ::1", ["127.0.0.1", "::1"]]
    ] as const) {
      const settings = GateSettings.parse({ ...kRequired, JOLLY_GATE_TRUST_PROXY: value });

      assert.deepEqual(settings.trustProxy, trustProxy);
    }
  });

  test("offers each provider with both credentials, called back on the public origin", () => {
    const settings = GateSettings.parse({
      ...kRequired,
      JOLLY_GATE_GITHUB_CLIENT_ID: "github-id",
      JOLLY_GATE_GITHUB_CLIENT_SECRET: "secret",
      JOLLY_GATE_GOOGLE_CLIENT_ID: "google-id",
      JOLLY_GATE_GOOGLE_CLIENT_SECRET: "secret"
    });
    const pkce = {
      state: "state",
      code_challenge: "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM",
      code_challenge_method: "S256"
    };

    const urls = Array.from(settings.providers(), (provider) => provider.authorizationUrl({
      state: "state",
      nonce: "nonce",
      codeVerifier: "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"
    }));

    assert.deepEqual(urls.map((url) => [url.origin + url.pathname, Object.fromEntries(url.searchParams)]), [
      ["https://github.com/login/oauth/authorize", {
        ...pkce,
        client_id: "github-id",
        redirect_uri: "https://studio.example.com/_gate/github/callback",
        scope: "read:user user:email"
      }],
      ["https://accounts.google.com/o/oauth2/v2/auth", {
        ...pkce,
        client_id: "google-id",
        redirect_uri: "https://studio.example.com/_gate/google/callback",
        response_type: "code",
        scope: "openid email profile",
        nonce: "nonce",
        prompt: "select_account"
      }]
    ]);
  });

  test("links the terms and the privacy policy, on the public origin or elsewhere", () => {
    const settings = GateSettings.parse({
      ...kRequired,
      JOLLY_GATE_TERMS_URL: "https://example.com/terms.pdf",
      JOLLY_GATE_PRIVACY_URL: "/legal/privacy.pdf"
    });

    assert.deepEqual(settings.footerLinks, [
      { label: "Terms of use", href: "https://example.com/terms.pdf" },
      { label: "Privacy policy", href: "/legal/privacy.pdf" }
    ]);
  });

  test("refuses a missing public URL, a short secret, half a provider or an unsafe link", () => {
    for (const [env, message] of [
      [{ JOLLY_GATE_PUBLIC_URL: undefined }, /JOLLY_GATE_PUBLIC_URL/],
      [{ JOLLY_GATE_PUBLIC_URL: "ftp://studio.example.com" }, /JOLLY_GATE_PUBLIC_URL/],
      [{ JOLLY_TRUSTED_SIGN_IN_SECRET: "short" }, /JOLLY_TRUSTED_SIGN_IN_SECRET/],
      [{ JOLLY_GATE_GITHUB_CLIENT_SECRET: "secret" }, /JOLLY_GATE_GITHUB_CLIENT_SECRET/],
      [{ JOLLY_GATE_GOOGLE_CLIENT_ID: "id" }, /JOLLY_GATE_GOOGLE_CLIENT_ID/],
      [{ JOLLY_GATE_TERMS_URL: "//evil.example/terms.pdf" }, /JOLLY_GATE_TERMS_URL/],
      [{ JOLLY_GATE_PRIVACY_URL: "ftp://example.com/privacy.pdf" }, /JOLLY_GATE_PRIVACY_URL/]
    ] as const) {
      assert.throws(() => GateSettings.parse({ ...kRequired, ...env }), {
        name: "TypeError",
        message
      }, JSON.stringify(env));
    }
  });
});
