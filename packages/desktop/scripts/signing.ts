// Import Third-party Dependencies
import type { MakerSquirrelConfig } from "@electron-forge/maker-squirrel";

// CONSTANTS
const kWindowsSigners = [
  "WINDOWS_CERTIFICATE_FILE",
  "WINDOWS_SIGN_WITH_PARAMS",
  "WINDOWS_SIGN_HOOK_MODULE_PATH"
];
const kNotaryKeys = [
  "APPLE_API_KEY",
  "APPLE_API_KEY_ID",
  "APPLE_API_ISSUER"
];
const kChromiumHelper = /\((?:GPU|Plugin|Renderer)\)\.app/;

export const MAC_ENTITLEMENTS = ["com.apple.security.cs.allow-jit"];
export const WINDOWS_HASHES: Array<WindowsHash> = ["sha256" as WindowsHash];

export interface MacFileSigning {
  entitlements: Array<string>;
}

export interface MacSigning {
  identity: string;
  optionsForFile: (filePath: string) => MacFileSigning | null;
}

export interface MacNotarization {
  appleApiKey: string;
  appleApiKeyId: string;
  appleApiIssuer: string;
}

export type WindowsSigning = NonNullable<MakerSquirrelConfig["windowsSign"]>;
export type WindowsHash = NonNullable<WindowsSigning["hashes"]>[number];

export interface PackagerSigning {
  osxSign?: MacSigning;
  osxNotarize?: MacNotarization;
  windowsSign?: WindowsSigning;
}

export interface SquirrelSigning {
  windowsSign?: WindowsSigning;
}

export interface ReleaseSigning {
  packager: PackagerSigning;
  squirrel: SquirrelSigning;
}

export function releaseSigning(
  env: NodeJS.ProcessEnv
): ReleaseSigning {
  const packager: PackagerSigning = {};
  const squirrel: SquirrelSigning = {};

  const identity = valueOf(env, "APPLE_SIGNING_IDENTITY");
  const notarize = notarization(env);
  if (identity !== undefined) {
    packager.osxSign = {
      identity,
      optionsForFile: (filePath) => (kChromiumHelper.test(filePath) ? null : {
        entitlements: [...MAC_ENTITLEMENTS]
      })
    };
  }
  if (notarize !== undefined) {
    if (identity === undefined) {
      throw new Error("Notarizing the macOS app needs APPLE_SIGNING_IDENTITY to sign it first.");
    }
    packager.osxNotarize = notarize;
  }

  if (kWindowsSigners.some((name) => valueOf(env, name) !== undefined)) {
    packager.windowsSign = windowsSigning();
    squirrel.windowsSign = windowsSigning();
  }

  return {
    packager,
    squirrel
  };
}

function windowsSigning(): WindowsSigning {
  return {
    hashes: [...WINDOWS_HASHES]
  };
}

function notarization(
  env: NodeJS.ProcessEnv
): MacNotarization | undefined {
  const appleApiKey = valueOf(env, "APPLE_API_KEY");
  const appleApiKeyId = valueOf(env, "APPLE_API_KEY_ID");
  const appleApiIssuer = valueOf(env, "APPLE_API_ISSUER");
  if (appleApiKey !== undefined && appleApiKeyId !== undefined && appleApiIssuer !== undefined) {
    return {
      appleApiKey,
      appleApiKeyId,
      appleApiIssuer
    };
  }

  const missing = kNotaryKeys.filter((name) => valueOf(env, name) === undefined);
  if (missing.length < kNotaryKeys.length) {
    throw new Error(`Notarizing the macOS app also needs ${missing.join(", ")}.`);
  }

  return undefined;
}

function valueOf(
  env: NodeJS.ProcessEnv,
  name: string
): string | undefined {
  const value = env[name];

  return value === undefined || value === "" ? undefined : value;
}
