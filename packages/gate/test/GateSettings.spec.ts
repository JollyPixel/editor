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
    const settings = GateSettings.parse(kRequired);

    assert.deepEqual(
      [settings.host, settings.port, settings.studioUrl.href, settings.publicUrl.href, settings.secure],
      ["127.0.0.1", 3100, "http://127.0.0.1:3000/", "https://studio.example.com/", true]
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
      JOLLY_GATE_GITHUB_CLIENT_ID: "id",
      JOLLY_GATE_GITHUB_CLIENT_SECRET: "secret",
      JOLLY_GATE_GOOGLE_CLIENT_ID: "",
      JOLLY_GATE_GOOGLE_CLIENT_SECRET: "",
      JOLLY_GATE_PRIVACY_URL: "/legal/privacy.pdf"
    });
    const providers = [...settings.providers()];

    assert.deepEqual(providers.map((provider) => provider.id), ["github"]);
    const authorization = providers[0].authorizationUrl({
      state: "state",
      nonce: "nonce",
      codeVerifier: "verifier"
    });
    assert.equal(
      authorization.searchParams.get("redirect_uri"),
      "https://studio.example.com/_gate/github/callback"
    );
    assert.deepEqual(settings.footerLinks, [
      { label: "Privacy policy", href: "/legal/privacy.pdf" }
    ]);
  });

  test("refuses a missing public URL, a short secret, half a provider or an unsafe link", () => {
    for (const env of [
      { JOLLY_TRUSTED_SIGN_IN_SECRET: kRequired.JOLLY_TRUSTED_SIGN_IN_SECRET },
      { ...kRequired, JOLLY_GATE_PUBLIC_URL: "ftp://studio.example.com" },
      { ...kRequired, JOLLY_TRUSTED_SIGN_IN_SECRET: "short" },
      { ...kRequired, JOLLY_GATE_GOOGLE_CLIENT_ID: "id" },
      { ...kRequired, JOLLY_GATE_TERMS_URL: "//evil.example/terms.pdf" },
      { ...kRequired, JOLLY_GATE_PRIVACY_URL: "ftp://example.com/privacy.pdf" }
    ]) {
      assert.throws(() => GateSettings.parse(env), TypeError);
    }
  });
});
