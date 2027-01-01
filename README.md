# Bleed

<!-- header:start -->
<!-- header:meta {"title":"Bleed","tagline_1":"Edit a local design.","tagline_2":"Review a copy and export the frame.","strip":"Layers \u00b7 Typography \u00b7 Image masks \u00b7 PNG export","licence":"MIT","lang":"TypeScript","has_release":true} -->

<div align="center">

[![ci](https://github.com/we-the-rebel-alliance/bleed-plugin/actions/workflows/ci.yml/badge.svg?branch=master)](https://github.com/we-the-rebel-alliance/bleed-plugin/actions/workflows/ci.yml)
[![docs](https://img.shields.io/badge/docs-mkdocs%20material-blue.svg)](https://we-the-rebel-alliance.github.io/bleed-plugin/)
[![release](https://img.shields.io/github/v/release/we-the-rebel-alliance/bleed-plugin?include_prereleases&label=release&logo=github)](https://github.com/we-the-rebel-alliance/bleed-plugin/releases)
[![licence](https://img.shields.io/badge/licence-MIT-yellow.svg)](LICENSE)
[![runtime](https://img.shields.io/badge/runtime-TypeScript-orange.svg)](#development)

</div>

```text
 ____  _               _
| __ )| | ___  ___  __| |
|  _ \| |/ _ \/ _ \/ _` |
| |_) | |  __/  __/ (_| |
|____/|_|\___|\___|\__,_|

   Edit a local design.
   Review a copy and export the frame.
```

<div align="center">

**Edit a local design. Review a copy and export the frame.**
Layers · Typography · Image masks · PNG export

[Docs](https://we-the-rebel-alliance.github.io/bleed-plugin/) · [Quickstart](#30-second-start) · [Contract](docs/reference/contract.md) · [Development](#development) · [Security](https://github.com/we-the-rebel-alliance/bleed-plugin/security/policy)

</div>

<!-- header:end -->

Make an editable cover, change the title on a copy and export the final frame as a PNG. Bleed uses [Anomaly’s local design server](https://github.com/anomalyco/bleed) through MCP. You can inspect a document without opening the editor or creating an account.

## What it does

- Inspect pages, search for a layer, read its style and bounds, and run page lint.
- Create frames with rectangles, ellipses, Inter text and local PNG images. Add image descriptions and a horizontal or vertical fade mask.
- Change text, colour, position, size, opacity and visibility in an editable copy.
- Preview a page or a single node. Export a PNG up to 4096 pixels per side.

## Contract

- **For:** creating local Bleed frames, inspecting layers, revising a copy and exporting PNGs.
- **Not for:** running arbitrary tools, sharing files, live project connections, scripts or external assets.
- **Publishes:** a GitHub Release with a plugin tarball, `conformance.json` and `SHA256SUMS`. The package includes the server bundle, manifest, skill, presentation and artwork.
- **Consumes:** `plugin-contract` v0.8.4 and the Linux x64 CLI and renderer from [Bleed v0.1.0-alpha.14](https://github.com/anomalyco/bleed/releases/tag/v0.1.0-alpha.14). Chromium is optional.
- **Run by:** OpenCode, targeting `2.6.7`. The manifest keeps `tested` empty pending full stock binary proof. The plugin checks host APIs at startup.

## Highlights

Each design preview reopens the private draft and renders the saved layout. Ask for before and after thumbnails when editing. The plugin keeps the reviewed bytes for up to five minutes. Saving checks the source fingerprints and publishes a new file. The original stays intact. Use Chromium for text because the CPU renderer can change widths and line breaks.

## 30-second start

[Install the runtime](docs/getting-started/installation.md) once. Substitute the absolute path to your Chromium executable. Omit `--chrome` for CPU rendering.

```sh
git clone --depth 1 --branch v0.0.2 https://github.com/we-the-rebel-alliance/bleed-plugin.git
cd bleed-plugin
python3 scripts/install-linux.py --chrome /usr/bin/chromium
opencode plugin add github:we-the-rebel-alliance/bleed-plugin#v0.0.2
```

Ask: “Make an 800 by 450 cover that says Quiet hours in dark blue on ivory. Show the preview, save the editable cover and export the frame at double size.”

## Documentation

- [Quick start](docs/getting-started/quick-start.md) and [installation](docs/getting-started/installation.md)
- Guides: [edit a design](docs/guides/editing.md) and [review and export](docs/guides/quality.md)
- Reference: [contract](docs/reference/contract.md), [configuration](docs/configuration.md), [access](docs/reference/access.md), [security](docs/security.md) and [errors](docs/reference/errors.md)
- Development: [architecture](docs/architecture.md), [testing](docs/development/testing.md) and [CI](docs/development/ci.md)

## Capabilities

<!-- generated:capabilities -->
### Methods

| Method | Class | Accounts | Operations |
|---|---|---|---|
| `status` | read | none | `bleed.status` |
| `runtime` | read | none | `bleed.read` |
| `inspect` | read | none | `bleed.read`, `file.read` |
| `layers` | read | none | `bleed.read`, `file.read` |
| `find` | read | none | `bleed.read`, `file.read` |
| `node` | read | none | `bleed.read`, `file.read` |
| `lint` | read | none | `bleed.read`, `file.read` |
| `preview` | read | none | `bleed.read`, `file.read` |
| `plan_create` | read | none | `bleed.read`, `file.read` |
| `create` | write | none | `bleed.create`, `file.read`, `file.write` |
| `plan_edit` | read | none | `bleed.read`, `file.read` |
| `edit` | write | none | `bleed.edit`, `file.read`, `file.write` |
| `plan_export` | read | none | `bleed.read`, `file.read` |
| `export` | write | none | `bleed.export`, `file.read`, `file.write` |

### Sources

| Source | Kind | Reads or output | Method | Category | Private | Operations | Cost |
|---|---|---|---|---|---|---|---|

### Actions

| Action | Effects | Preview | Commit |
|---|---|---|---|
| `bleed.create` | local | `plan_create` | `create` |
| `bleed.edit` | local | `plan_edit` | `edit` |
| `bleed.export` | local | `plan_export` | `export` |

### Bus events

None.
<!-- /generated:capabilities -->

## Errors

<!-- generated:errors -->
| Code | Meaning |
|---|---|
| `NEEDS_SIGN_IN` | the account is not signed in |
| `SCOPE_MISSING` | the call needs a scope the person has not confirmed |
| `ACCOUNT_REQUIRED` | the plugin serves several accounts and the call names none |
| `ACCOUNT_UNKNOWN` | the call names an alias the plugin does not serve |
| `ACCOUNT_MISMATCH` | the item belongs to another account |
| `CURSOR_INVALID` | the cursor is malformed, or belongs to another source, account or scope |
| `CURSOR_EXPIRED` | the provider no longer keeps the history the cursor names |
| `RATE_LIMITED` | the provider asked the plugin to slow down |
| `BUDGET_EXCEEDED` | the read would cost more than the person allows |
| `SOURCE_DISABLED` | the person turned this source or action off |
| `TOO_LARGE` | the answer is larger than the source's maxBytes |
| `INPUT_INVALID` | the input does not match the method's schema |
| `SOURCE_UNKNOWN` | the plugin declares no such source |
| `NOT_FOUND` | the requested item does not exist |
| `SCHEMA_VIOLATION` | an answer does not keep the contract's shape |
| `PERMISSION_DENIED` | the person's grant does not cover the call, or the person declined the change |
| `PLAN_INVALID` | the plan is missing, or belongs to another method |
| `PLAN_USED` | the plan is already in flight or failed after starting |
| `GRANT_INVALID` | the action grant did not verify, or was already spent |
| `HOST_UNTESTED` | OpenCode is outside the plugin's tested range |
| `OPTIONS_INVALID` | the plugin's options do not match their schema |
| `UNAVAILABLE` | the provider could not be reached |
<!-- /generated:errors -->

## Development

Use Node 24. See [Contributing](CONTRIBUTING.md) for native tests and release checks.

```sh
npm ci --ignore-scripts
npm run check
```

## Release

An approved annotated `v<version>` tag on a green `master` commit publishes a [GitHub Release](https://github.com/we-the-rebel-alliance/bleed-plugin/releases). See the [release procedure](docs/development/release.md).

## Licence

[MIT](LICENSE). See [NOTICE](NOTICE) for bundled packages and [native assets](docs/reference/native-assets.md) for separate tools.
