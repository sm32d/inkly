# Code signing policy

**Status: the GitHub installer is not code-signed.** `Inkly_<version>_x64-setup.exe` is published unsigned, with its SHA-256 checksum on the release page, so Windows SmartScreen may warn about an unknown publisher on first run.

## Why

We applied to the [SignPath Foundation](https://signpath.org) open-source programme and were told the project does not yet show enough public adoption for a Foundation certificate. We may reapply once Inkly has more users and contributors. Until then there are two ways to get Inkly:

- **GitHub release (unsigned).** Check the download against the SHA-256 on the release page.
- **[Microsoft Store](https://apps.microsoft.com/detail/9N64KWSGZW3T) (signed by Microsoft, recommended).** The listing, "Inkly PDF", is built from the same source as an MSIX package. Microsoft signs Store packages, so there is no publisher warning.

## How builds are made

- Every release is built by the GitHub Actions workflow `.github/workflows/release.yml` from a version tag (`v*`) in this public repository.
- The workflow builds from the checked-in source with locked dependencies (`npm ci`, `Cargo.lock`).
- The Store package is made by `scripts/build-msix.ps1` from the same compiled `inkly.exe`, using the manifest template in `src-tauri/msix/`. It is submitted to Partner Center by hand.
- Nothing is signed from a developer's own machine except throwaway self-signed test packages that are never published.

## Roles

Inkly has a single maintainer, who acts as author, reviewer and approver of releases.

| Role | Who |
|---|---|
| Author | SuMe ([sume.uk](https://sume.uk)) |
| Reviewer | SuMe |
| Approver | SuMe |

## Privacy

Inkly does not send any data over the network and has no telemetry. Files you open and your saved signatures stay on your computer. See the [README](../README.md#privacy).

## Open-source licence

Inkly is released under the [GNU General Public License v3.0](../LICENSE). It contains no proprietary components. Third-party libraries and their licences are listed in the [README](../README.md#third-party-software).

## Reporting a problem

If you believe an Inkly build is malicious or has been tampered with, report it through the contact details at [sume.uk](https://sume.uk).
