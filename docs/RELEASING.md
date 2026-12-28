# Releasing Inkly

A release is a version tag on `main`. Pushing a tag `vX.Y.Z` starts `.github/workflows/release.yml`, which builds the Windows installer on a GitHub runner and publishes it with a generated changelog.

## Version numbers

Inkly uses [SemVer](https://semver.org): `MAJOR.MINOR.PATCH`. It stays on `0.x` until the Windows app has had real use; `1.0.0` means the file format and behaviour are stable.

| Bump | When | Example |
| --- | --- | --- |
| Patch | Bug fixes, copy and docs only. No new features. | 0.2.0 → 0.2.1 |
| Minor | A new feature or a visible change in behaviour. | 0.2.1 → 0.3.0 |
| Major | A break: something older versions or saved files can no longer handle. | 0.x → 1.0.0 |

Rules:

- Tags are always `vX.Y.Z` (or `vX.Y.Z-alpha.N`, `-beta.N`, `-rc.N` for pre-releases), cut from `main`.
- A tag is never moved or reused. If a release is bad, ship the next patch.
- You do not need to bump `package.json`, `src-tauri/tauri.conf.json` or `src-tauri/Cargo.toml` before tagging. The workflow reads the version from the tag and applies it inside the build runner (including the Microsoft Store package's `X.Y.Z.0` version).

## Cutting a release

1. Be on `main`, up to date, with a clean working tree.
2. Install and smoke-test the build if the change touches saving, opening or the installer (see [BUILDING.md](BUILDING.md) for `npx tauri build`).
3. Tag the commit and push the tag:

   ```powershell
   git tag v0.5.0
   git push origin main v0.5.0
   ```

   If you also want to bump the manifests in git for local builds, `npm run release -- 0.5.0` still does that and creates the tag (add `--push` to push both).
4. Open the repository's Actions tab and wait for the run to go green, then check the release page has `Inkly_X.Y.Z_x64-setup.exe` attached.
5. Add a one-line headline at the top of the release notes, written for users, not from commit messages.
6. Microsoft Store: download the `inkly-windows-store-msix` artifact from the same run. In Partner Center, open Inkly PDF, start a new submission, replace the package on the Packages page with the new `.msix`, update "What's new", and submit. Do not upload a self-signed test package.

## Keeping the changelog readable

The changelog is generated from commit messages, so write them for a reader: say what changed for the user. Keep the `Release X.Y.Z` commit for version bumps only.

## Not done yet

- The GitHub installer is not code-signed, so Windows SmartScreen warns on first run. The Store version is signed by Microsoft. The SignPath Foundation declined for lack of public adoption; reapply once Inkly has more users.
- The Store submission is manual. Automating it would need a Partner Center API app registration.
- The app has no update check (it never goes online). If one is added, it will compare against these tags, so keep them reliable.
