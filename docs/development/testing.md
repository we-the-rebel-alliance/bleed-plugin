# Testing

Use Node 24 and `npm ci --ignore-scripts`. Run `npm run check` for lint, type checks, bundling, tests, package contents, contract checks and generated docs. After changing the manifest or receipts, run `npm run fixtures`, `npm run docs` and `npm run bundle`. Keep the generated files in Git.

The regular suite uses a small local archive and a simulated MCP session. A generic contract workspace can lack the runtime and input designs. It can flag confirmation and replay as unproven for each action. Run the native checks separately.

```sh
BLEED_HOME="$HOME/.local/share/opencode/runtimes/bleed/0.1.0-alpha.14" npm run test:native
```

Run once with a CPU installation and again with a browser installation. Native tests exercise saving and reopening, text and geometry changes, PNG placement, masking, renderer selection, scaling, missing layers and changed sources. The packed plugin runs all 14 methods with the OpenCode 2.6.7 server library in a disposable home. Stock CLI installation is a separate CI check.

## Suites

- `test/conformance/fixture.test.ts`
- `test/host/act.test.ts`
- `test/host/host.test.ts`
- `test/host/skills.test.ts`
- `test/unit/docs-drift.test.ts`
- `test/unit/design.test.ts`
- `test/unit/grants.test.ts`
- `test/unit/lockfile.test.ts`
- `test/unit/notice.test.ts`
- `test/unit/presentation.test.ts`
- `test/unit/skills.test.ts`
- `test/native/design.ts`
- `test/native/stock.mjs`
