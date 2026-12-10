# Signing

`package` signs only when signing variables are set, and builds unsigned
otherwise.

## macOS

- `APPLE_SIGNING_IDENTITY`: a Developer ID Application identity in the
  keychain.
- `APPLE_API_KEY` (the path to an App Store Connect `.p8` key),
  `APPLE_API_KEY_ID` and `APPLE_API_ISSUER`: notarize the signed app. Setting
  only some of them fails the build.

The app and its plain helper get only the `allow-jit` entitlement; the GPU,
plugin and renderer helpers keep Electron's.

## Windows

`WINDOWS_CERTIFICATE_FILE` (with `WINDOWS_CERTIFICATE_PASSWORD`),
`WINDOWS_SIGN_WITH_PARAMS` or `WINDOWS_SIGN_HOOK_MODULE_PATH` signs every
`.exe`, `.dll`, `.node` and `.ps1` of the app, and the Squirrel installer, with
SHA-256. The [@electron/windows-sign](https://github.com/electron/windows-sign)
README lists the other variables it reads.

## Release workflow

The build job runs in the `desktop-release` environment: restrict its
deployment branches to `main`, so that no other branch can use its secrets.

- macOS signs and notarizes when the environment has `APPLE_CERTIFICATE` (a
  base64 `.p12`), `APPLE_CERTIFICATE_PASSWORD`, `APPLE_SIGNING_IDENTITY`,
  `APPLE_API_KEY` (the `.p8` content), `APPLE_API_KEY_ID` and
  `APPLE_API_ISSUER`, then checks the signature and the notarization.
- Windows: no step sets a signing variable yet. Once one does, the build
  checks that every binary has a valid signature.
