// Import Node.js Dependencies
import assert from "node:assert/strict";
import { describe, it } from "node:test";

// Import Internal Dependencies
import {
  MAC_ENTITLEMENTS,
  WINDOWS_HASHES,
  releaseSigning
} from "../../scripts/signing.ts";

// CONSTANTS
const kIdentity = "Developer ID Application: Jolly (TEAM123456)";
const kNotary = {
  APPLE_API_KEY: "/tmp/notary.p8",
  APPLE_API_KEY_ID: "KEY123",
  APPLE_API_ISSUER: "issuer-uuid"
};
const kApp = "/out/JollyPixel.app";

describe("releaseSigning", () => {
  it("signs nothing without signing variables", () => {
    assert.deepEqual(releaseSigning({}), {
      packager: {},
      squirrel: {}
    });
  });

  it("treats empty variables, as unset GitHub secrets give, as missing", () => {
    assert.deepEqual(releaseSigning({
      APPLE_SIGNING_IDENTITY: "",
      APPLE_API_KEY: "",
      WINDOWS_CERTIFICATE_FILE: ""
    }), {
      packager: {},
      squirrel: {}
    });
  });

  it("signs the macOS app with the identity and notarizes it with the API key", () => {
    const { packager, squirrel } = releaseSigning({
      APPLE_SIGNING_IDENTITY: kIdentity,
      ...kNotary
    });

    assert.equal(packager.osxSign?.identity, kIdentity);
    assert.deepEqual(packager.osxNotarize, {
      appleApiKey: kNotary.APPLE_API_KEY,
      appleApiKeyId: kNotary.APPLE_API_KEY_ID,
      appleApiIssuer: kNotary.APPLE_API_ISSUER
    });
    assert.equal(packager.windowsSign, undefined);
    assert.deepEqual(squirrel, {});
  });

  it("signs without notarizing when only the identity is set", () => {
    const { packager } = releaseSigning({
      APPLE_SIGNING_IDENTITY: kIdentity
    });

    assert.notEqual(packager.osxSign, undefined);
    assert.equal(packager.osxNotarize, undefined);
  });

  it("gives the app and its plain helper only the JIT entitlement", () => {
    const { packager } = releaseSigning({
      APPLE_SIGNING_IDENTITY: kIdentity
    });
    assert.ok(packager.osxSign);
    const optionsForFile = packager.osxSign.optionsForFile;

    for (const file of [
      kApp,
      `${kApp}/Contents/Frameworks/JollyPixel Helper.app`,
      `${kApp}/Contents/Resources/server/node_modules/sharp/build/sharp.node`
    ]) {
      assert.deepEqual(optionsForFile(file), {
        entitlements: MAC_ENTITLEMENTS
      });
    }
  });

  it("leaves Chromium's GPU, plugin and renderer helpers their own entitlements", () => {
    const { packager } = releaseSigning({
      APPLE_SIGNING_IDENTITY: kIdentity
    });
    assert.ok(packager.osxSign);
    const optionsForFile = packager.osxSign.optionsForFile;

    for (const helper of ["GPU", "Plugin", "Renderer"]) {
      const name = `JollyPixel Helper (${helper})`;
      assert.equal(optionsForFile(`${kApp}/Contents/Frameworks/${name}.app/Contents/MacOS/${name}`), null);
    }
  });

  it("refuses a partial notarization key", () => {
    assert.throws(() => releaseSigning({
      APPLE_SIGNING_IDENTITY: kIdentity,
      APPLE_API_KEY_ID: kNotary.APPLE_API_KEY_ID
    }), {
      message: "Notarizing the macOS app also needs APPLE_API_KEY, APPLE_API_ISSUER."
    });
  });

  it("refuses to notarize an app it does not sign", () => {
    assert.throws(() => releaseSigning(kNotary), {
      message: "Notarizing the macOS app needs APPLE_SIGNING_IDENTITY to sign it first."
    });
  });

  for (const name of [
    "WINDOWS_CERTIFICATE_FILE",
    "WINDOWS_SIGN_WITH_PARAMS",
    "WINDOWS_SIGN_HOOK_MODULE_PATH"
  ]) {
    it(`signs the Windows app and its Squirrel installer with SHA-256 when ${name} is set`, () => {
      const { packager, squirrel } = releaseSigning({
        [name]: "value"
      });

      assert.deepEqual(packager, {
        windowsSign: {
          hashes: WINDOWS_HASHES
        }
      });
      assert.deepEqual(squirrel, {
        windowsSign: {
          hashes: WINDOWS_HASHES
        }
      });
    });
  }
});
