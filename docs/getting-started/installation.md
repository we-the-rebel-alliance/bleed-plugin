# Installation

Use Linux x64, Python 3.10 or later, Git, curl and an installed OpenCode host. Run the following as the host user. For accurate typography, supply the absolute path to a trusted local Chromium or Chrome headless shell. Omit `--chrome` for CPU-only use. The installer never downloads a browser.

```sh
git clone --depth 1 --branch v0.0.2 https://github.com/we-the-rebel-alliance/bleed-plugin.git
cd bleed-plugin
python3 scripts/install-linux.py --chrome /usr/bin/chromium
opencode plugin add github:we-the-rebel-alliance/bleed-plugin#v0.0.2
```

If you installed the pinned runtime with plugin v0.0.1, keep that runtime and update the plugin entry to v0.0.2. Skip the native installation step.

The script checks the exact [archive, executable and renderer](../reference/native-assets.md). To use an existing download add `--archive /absolute/path/Bleed-linux-x86_64.tar.gz`. The default private directory is `~/.local/share/opencode/runtimes/bleed/0.1.0-alpha.14`. For a separate install, pass a fresh absolute directory argument and set `BLEED_HOME` in the OpenCode server environment. Existing installations are left alone.

Reload the plugin and run `status`, then `runtime`. `browser: true` means a Chromium executable is configured. Render a test frame to confirm its system libraries, browser sandbox and graphics backend work. The upstream CLI reports `0.1.0` without the alpha suffix. The file digests establish the actual release.

There is no sign-in. Installation of the OpenCode package alone registers the tools and the guide. It does not install or launch native software. See [configuration](../configuration.md).
