import assert from "node:assert/strict"
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, symlinkSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { test } from "node:test"
import { handlersFor } from "../../src/handlers/index.ts"
import { manifest } from "../../src/manifest.ts"
import { document, png as dimensions } from "../../src/provider/formats.ts"
import { studio, type Data, type Studio } from "../../src/provider/runner.ts"
import { digest, local } from "../../src/workspace.ts"
import { createTempWorkspace, design, fake, png, run, scenarios } from "../support/handlers.ts"

function fixture(t: { after(fn: () => void): void }, cli: Studio = fake) {
  const ws = createTempWorkspace()
  t.after(ws.cleanup)
  const handlers = handlersFor(ws.dir, cli, "2.6.7")
  const call = (name: string, input: Data, plan?: unknown) => run(handlers, name, input, { plan })
  return { ws, call, handlers, path: (file: string) => join(ws.dir, file) }
}

test("the public surface is exactly the declared methods, with three local writes", t => {
  const { handlers } = fixture(t)
  assert.deepEqual(Object.keys(handlers).sort(), Object.keys(manifest.methods).sort())
  assert.equal(Object.keys(handlers).length, 14)
  assert.deepEqual(manifest.actions.map(a => a.id), scenarios.map(a => a.id))
  assert.deepEqual(manifest.actions.map(a => a.effects), [["local"], ["local"], ["local"]])
})
test("relative files reject hidden components, schemes, drive names and traversal", () => {
  for (const bad of ["/out.png", "./a.png", "a/.private/a.png", "a/../b.png", "a//b.png", "~/out.png",
    "https://example.org/a.png", "c:\\out.png", "a.png\n", "a.jpg", "a.png ", "a\0.png"]) {
    assert.throws(() => local(bad, [".png"]), /INPUT_INVALID/)
  }
  assert.equal(local("Work file/稿.PNG", [".png"]), "Work file/稿.PNG")
})
test("document preflight validates names, lengths, checksums and the complete directory", () => {
  assert.deepEqual(document(design), { pages: 1, nodes: 2, assets: 0, masks: 0 })
  for (const pos of [0, 30, 42, 87, design.length - 22, design.length - 6, design.length - 1]) {
    const changed = Buffer.from(design)
    changed[pos] = (changed[pos] ?? 0) ^ 1
    assert.throws(() => document(changed))
  }
  assert.throws(() => document(design.subarray(0, -20)))
})
test("PNG preflight refuses a damaged, oversized or partial image", () => {
  assert.deepEqual(dimensions(png), { width: 64, height: 64 })
  for (const index of [0, 16, 20, 24, 25, 28, 44, png.length - 1]) {
    const bad = Buffer.from(png)
    bad[index] = (bad[index] ?? 0) ^ 0xff
    assert.throws(() => dimensions(bad))
  }
  assert.throws(() => dimensions(png.subarray(0, -12)))
})
test("no linked inputs, output ancestors or existing destinations", async t => {
  const { call, path, ws } = fixture(t)
  symlinkSync(path("sample.bleed"), path("link.bleed"))
  mkdirSync(path("nested"))
  symlinkSync(path("nested"), path("redirect"))
  await assert.rejects(call("inspect", { file: "link.bleed" }), /INPUT_INVALID/)
  for (const output of ["sample.bleed", "redirect/new.bleed", "bad.png", "no/sub.bleed"]) {
    await assert.rejects(call("plan_create", { ...scenarios[0].input, output }), /INPUT_INVALID/)
  }
  assert.equal(readdirSync(ws.dir).some(item => item.startsWith(".bleed-")), false)
})
test("preview does not publish and commit saves exactly its bytes once", async t => {
  const { call, path } = fixture(t)
  const plan = await call("plan_export", { ...scenarios[2].input, includeImage: true }) as {
    output: { result: { sha256: string; preview: { thumbnail: { dataUrl: string } } } }
  }
  assert.equal(existsSync(path("sample.png")), false)
  assert.equal(plan.output.result.sha256, digest(png))
  assert.equal(plan.output.result.preview.thumbnail.dataUrl, `data:image/png;base64,${png.toString("base64")}`)
  assert.deepEqual(await call("export", {}, plan), { output: plan.output, trust: "untrusted" })
  assert.deepEqual(readFileSync(path("sample.png")), png)
  assert.equal(statSync(path("sample.png")).mode & 0o777, 0o600)
  await assert.rejects(call("export", {}, plan), /PLAN_INVALID/)
})
test("a changed design between preview and publication invalidates the plan", async t => {
  const { call, path } = fixture(t)
  const plan = await call("plan_edit", scenarios[1].input)
  writeFileSync(path("sample.bleed"), Buffer.concat([design, Buffer.from("x")]))
  await assert.rejects(call("edit", {}, plan), /PLAN_INVALID/)
  assert.equal(existsSync(path("copy.bleed")), false)
})
test("a changed placed PNG invalidates a new document", async t => {
  const { call, path } = fixture(t)
  writeFileSync(path("photo.png"), png)
  const plan = await call("plan_create", { ...scenarios[0].input, layers: [{ kind: "image", x: 0, y: 0, width: 64, height: 64, file: "photo.png" }] })
  writeFileSync(path("photo.png"), Buffer.concat([png, Buffer.from("changed")]))
  await assert.rejects(call("create", {}, plan), /PLAN_INVALID/)
  assert.equal(existsSync(path("new.bleed")), false)
})
test("a race for the same name preserves the winning file", async t => {
  const { call, path } = fixture(t)
  const plans = await Promise.all([0, 1].map(() => call("plan_export", scenarios[2].input)))
  const result = await Promise.allSettled(plans.map(plan => call("export", {}, plan)))
  assert.equal(result.filter(x => x.status === "fulfilled").length, 1)
  assert.deepEqual(readFileSync(path("sample.png")), png)
})
test("a file that appears after preview remains untouched", async t => {
  const { call, path } = fixture(t)
  const plan = await call("plan_create", scenarios[0].input)
  writeFileSync(path("new.bleed"), "original")
  await assert.rejects(call("create", {}, plan), /INPUT_INVALID/)
  assert.equal(readFileSync(path("new.bleed"), "utf8"), "original")
})
test("a plan is private to the operation and host instance", async t => {
  const { call, path } = fixture(t)
  const plan = await call("plan_create", scenarios[0].input)
  await assert.rejects(call("edit", {}, plan), /PLAN_INVALID/)
  await assert.rejects(fixture(t).call("create", {}, plan), /PLAN_INVALID/)
  await assert.rejects(call("create", {}, { method: "create", payload: { key: "missing" } }), /PLAN_INVALID/)
  assert.equal(existsSync(path("new.bleed")), false)
})
test("eviction refuses the oldest draft and retains the latest", async t => {
  const { call } = fixture(t)
  const first = await call("plan_create", scenarios[0].input)
  let latest: unknown
  for (let i = 0; i < 12; i++) latest = await call("plan_create", scenarios[0].input)
  await assert.rejects(call("create", {}, first), /PLAN_INVALID/)
  await call("create", {}, latest)
})
test("empty, ambiguous or mismatched edits fail without writes", async t => {
  const { call, path } = fixture(t)
  const id = "n_1:2"
  for (const changes of [[], [{ id }], [{ id, text: "not text" }], [{ id, fill: "red" }], [{ id: "?", name: "x" }], [{ id, x: 1 }, { id, y: 2 }]]) {
    await assert.rejects(call("plan_edit", { ...scenarios[1].input, changes }), /INPUT_INVALID/)
  }
  await assert.rejects(call("preview", { file: "sample.bleed", pageId: "n_1:1", nodeId: id }), /INPUT_INVALID/)
  assert.equal(existsSync(path("copy.bleed")), false)
})
test("refuse an unsupported renderer, invalid title and invalid layer controls", async t => {
  const { call } = fixture(t)
  await assert.rejects(call("plan_create", { ...scenarios[0].input, renderer: "browser" }), /UNAVAILABLE/)
  for (const patch of [{ title: "--out" }, { background: "blue" }, { layers: [{ kind: "text" }] }, { layers: [{ kind: "rect", file: "bad.png" }] }]) {
    await assert.rejects(call("plan_create", { ...scenarios[0].input, ...patch }), /INPUT_INVALID/)
  }
  for (const timeoutMs of [0, 999, 300000, 1100.2, "2000"]) assert.throws(() => studio({ timeoutMs }), /INPUT_INVALID/)
})
test("cancelled calls leave no output", async t => {
  const { handlers, path } = fixture(t)
  await assert.rejects(run(handlers, "plan_export", scenarios[2].input, { signal: AbortSignal.abort() }), /UNAVAILABLE/)
  assert.equal(existsSync(path("sample.png")), false)
})

test("image descriptions must be meaningful single lines and belong to an image on creation", async t => {
  const { call } = fixture(t)
  for (const altText of ["  ", "one\nsecond"]) {
    await assert.rejects(call("plan_edit", { ...scenarios[1].input, changes: [{ id: "n_1:2", altText }] }), /INPUT_INVALID/)
  }
  await assert.rejects(call("plan_create", { ...scenarios[0].input, layers: [{ kind: "rect", altText: "Picture" }] }), /INPUT_INVALID/)
})
