# Configuration

Keep existing plugins. Add this entry to the list or use the [installer](getting-started/installation.md). `BLEED_HOME` is an operator setting. Requests cannot supply an executable path. The default access is `all`. To require approval for every save:

```json
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": [
    {
      "package": "github:we-the-rebel-alliance/bleed-plugin#v0.0.2",
      "options": { "access": "ask-changes" }
    }
  ]
}
```

<!-- generated:configuration -->
| Option | Type | Default | Description |
|---|---|---|---|
| `access` | `all` \| `ask-changes` \| `read-only` | `"all"` | How much the plugin methods may do: under all every non-denied method runs under your rules, ask-changes asks before changes, and read-only allows reads only. |
| `allowUntestedHost` | boolean | `false` | Accepted and has no effect. The plugin starts on other OpenCode versions, and status reports them as untested. |
| `timeoutMs` | integer | `120000` | Time limit in milliseconds for one local Bleed process. |
<!-- /generated:configuration -->
