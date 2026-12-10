# Releases

The installers ship to [JollyPixel/desktop](https://github.com/JollyPixel/desktop/releases)
under `v<version>` tags.

## Workflow

The Desktop release workflow runs on a push to `main` that changes
`package.json`, or by hand. It releases only when:

- the `DESKTOP_RELEASES_TOKEN` secret is set: a fine-grained token with read
  and write access to the contents of `JollyPixel/desktop`;
- `CHANGELOG.md` has a section for the version;
- `JollyPixel/desktop` has no `v<version>` release yet.

It packages the app on Windows, macOS and Linux, attests the installers and
publishes them with a `SHA256SUMS` file and the version's CHANGELOG section.
Run it by hand to retry a failed release; to redo a published one, delete it
first.

## Updates

A packaged app checks [update.electronjs.org](https://update.electronjs.org)
at start, then every hour. It downloads a newer release in the background,
offers to restart into it, and otherwise installs it at the next start.
Windows updates through Squirrel. macOS refuses updates to an unsigned app,
and Linux has no updater: download the new zip instead.

## Unsigned installers

The releases are not [signed](./signing.md) yet:

- Windows: SmartScreen warns before the first run. Choose **More info**, then
  **Run anyway**.
- macOS blocks a downloaded app: run
  `xattr -dr com.apple.quarantine JollyPixel.app`.

## Checking a download

The attestation proves that a file was built by this repository's workflow,
and `SHA256SUMS` lists every installer's checksum:

```bash
$ gh attestation verify <file> --repo JollyPixel/editor
$ sha256sum --check --ignore-missing SHA256SUMS
```
