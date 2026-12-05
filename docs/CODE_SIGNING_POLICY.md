# Code signing policy

**Status: not signed yet.** Releases are currently published unsigned, with their SHA-256 checksum on the release page. This policy describes how signing will work once Inkly is accepted into the [SignPath Foundation](https://signpath.org) open-source programme. This page will be updated when that happens.

## Attribution

Once releases are signed, they will carry this notice:

> Free code signing provided by [SignPath.io](https://signpath.io), certificate by [SignPath Foundation](https://signpath.org).

The certificate is issued to SignPath Foundation, so Windows will show SignPath Foundation as the publisher of signed builds.

## What is signed

Only the Windows installer built from this repository, `Inkly_<version>_x64-setup.exe`. Nothing is signed from a developer's own machine.

## How builds are made

- Every signed release is built by the GitHub Actions workflow `.github/workflows/release.yml` from a version tag (`v*`) in this public repository.
- The workflow builds from the checked-in source with locked dependencies (`npm ci`, `Cargo.lock`) and uploads the unsigned installer as a build artifact.
- The signing request is submitted from that workflow run, so the binary being signed is exactly what the repository's source produced.

## Roles

Inkly currently has a single maintainer, who acts as author, reviewer and approver of signing requests.

| Role | Who |
|---|---|
| Author | SuMe ([sume.uk](https://sume.uk)) |
| Reviewer | SuMe |
| Approver | SuMe |

Anyone given repository write access will be listed here, and must use multi-factor authentication on GitHub and SignPath.

## Privacy

Inkly does not send any data over the network and has no telemetry. Files you open and your saved signatures stay on your computer. See the [README](../README.md#privacy).

## Open-source licence

Inkly is released under the [GNU General Public License v3.0](../LICENSE). It contains no proprietary components. Third-party libraries and their licences are listed in the [README](../README.md#third-party-software).

## Reporting a problem

If you believe a signed Inkly build is malicious or has been tampered with, report it through the contact details at [sume.uk](https://sume.uk) so the certificate can be reviewed.
