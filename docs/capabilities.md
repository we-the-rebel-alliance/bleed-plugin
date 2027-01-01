# Capabilities

Fourteen methods include three preview and commit pairs. See [editing](guides/editing.md) and [review](guides/quality.md).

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
