# Contract

- **For:** creating local Bleed frames, inspecting layers, revising a copy and exporting PNGs.
- **Not for:** running arbitrary tools, sharing files, live project connections, scripts or external assets.
- **Publishes:** a GitHub Release with a plugin tarball, `conformance.json` and `SHA256SUMS`. The package includes the server bundle, manifest, skill, presentation and artwork.
- **Consumes:** `plugin-contract` v0.8.4 and the Linux x64 CLI and renderer from [Bleed v0.1.0-alpha.14](https://github.com/anomalyco/bleed/releases/tag/v0.1.0-alpha.14). Chromium is optional.
- **Run by:** OpenCode, targeting `2.6.7`. The manifest keeps `tested` empty pending full stock binary proof. The plugin checks host APIs at startup.

Wire version 2. Eight reads cover status, runtime, document inspection, tree, search, node, lint and rendering. Each of three writes has a separate preview. The plan carries output details, changes, cost and a `planId`. Use only that ID for the matching commit. Reports carry `trust: "untrusted"`. No events or accounts.

See [capabilities](../capabilities.md) and [file limits](access.md).
