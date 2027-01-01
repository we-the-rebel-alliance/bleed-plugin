import assert from "node:assert/strict"
import { copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { test } from "node:test"
import { handlersFor } from "../../src/handlers/index.ts"
import { document, png } from "../../src/provider/formats.ts"
import { type Data, record, studio } from "../../src/provider/runner.ts"
import { digest } from "../../src/workspace.ts"
import { createTempWorkspace, run } from "../support/handlers.ts"

function native(t: { after(fn: () => void): void }) {
  const ws = createTempWorkspace("bleed-native-")
  t.after(ws.cleanup)
  const path = (file: string) => join(ws.dir, file)
  const handlers = handlersFor(ws.dir, studio({}), "2.6.7")
  const read = async (method: string, input: Data) => record(record(await run(handlers, method, input)).report)
  async function save(method: string, input: Data) {
    const file = path(String(input.output))
    const plan = record(await run(handlers, `plan_${method}`, input))
    assert.equal(existsSync(file), false)
    const answer = record(await run(handlers, method, { planId: "native" }, { plan }))
    assert.deepEqual(answer.output, plan.output)
    const result = record(record(plan.output).result)
    assert.equal(result.sha256, digest(readFileSync(file)))
    return result
  }
  return { read, save, path, handlers }
}

const card = { title: "Native proof", width: 512, height: 240, output: "one.bleed", background: "#F1F4F7",
  layers: [
    { kind: "rect", name: "Line", fill: "#336699", x: 18, y: 120, width: 192, height: 10, radius: 5 },
    { kind: "ellipse", name: "Disc", fill: "#FF6600", x: 260, y: 38, width: 42, height: 42 },
    { kind: "text", name: "Title", text: "First", x: 18, y: 30, width: 218, height: 64, fontSize: 44, fontWeight: 700 },
  ] }

test("new layers reopen in drawing order and an edited copy keeps the original intact", async t => {
  const { read, save, path } = native(t)
  const made = await save("create", card)
  const file = card.output
  const original = readFileSync(path(file))
  const root = made.frame
  const tree = await read("layers", { file, nodeId: root, depth: 2 })
  assert.deepEqual((tree.children as Data[]).map(c => c.kind), ["rect", "ellipse", "text"])
  const [line, disc, title] = made.layerIds as string[]
  const found = await read("find", { file, within: root, text: "First", limit: 1 })
  assert.equal(record((found.matches as unknown[])[0]).id, title)
  const output = "two.bleed"
  const copy = await save("edit", { file, output, nodeId: root, includeImage: true, changes: [
    { id: title, text: "Second", fill: "#AABBCC", fontWeight: 600, fontSize: 35, x: 22 },
    { id: line, name: "Rule", width: 230, radius: 3, opacity: 0.75 }, { id: disc, visible: false },
  ], additions: [{ parent: root, kind: "rect", x: 32, y: 188, width: 48, height: 10 }] })
  assert.equal(copy.pixelsChanged, true)
  assert.ok(record(copy.before).thumbnail && record(copy.preview).thumbnail)
  assert.equal(record(copy.before).sha256, record(made.preview).sha256)
  assert.deepEqual(readFileSync(path(file)), original)
  const node = async (nodeId: unknown) => record((await read("node", { file: output, nodeId })).node)
  const heading = await node(title)
  assert.equal(record(heading.text).content, "Second")
  assert.equal(record(record(heading.text).style).font_weight, 600)
  assert.equal(heading.x, 22)
  const rule = await node(line)
  assert.deepEqual([rule.name, rule.w, rule.radii, rule.opacity], ["Rule", 230, 3, 0.75])
  assert.equal((await node(disc)).visible, false)
  assert.equal(document(readFileSync(path(output))).nodes, 6)
})

test("an embedded image and a rasterised fade mask survive reopening", async t => {
  const { save, read, path } = native(t)
  copyFileSync(new URL("../../assets/icon-128.png", import.meta.url), path("icon.png"))
  const photo = { kind: "image", file: "icon.png", altText: "A pink and orange letter B.", width: 128, height: 128, x: 330, y: 58 }
  const data = await save("create", { ...card, layers: [...card.layers, { ...photo, fade: "right" }, { ...photo, x: 70, y: 106, width: 96, height: 96 }] })
  const file = card.output
  const inspect = await read("inspect", { file })
  assert.equal(inspect.assets, 1)
  assert.equal(inspect.masks, 1)
  const image = await read("node", { file, nodeId: (data.layerIds as string[])[3] })
  assert.ok(record(record(image.node).pixel).mask_surface_id)
  const preview = await read("preview", { file, nodeId: data.frame })
  assert.equal(preview.sha256, record(data.preview).sha256)
  const placed = await read("node", { file, nodeId: (data.layerIds as string[])[4] })
  assert.equal(record(placed.node).w, 96)
  assert.equal(record(placed.node).alt_text, photo.altText)
  assert.equal(record(image.node).alt_text, photo.altText)
  const issues = (await read("lint", { file })).issues as Data[]
  assert.ok(!issues.some(issue => issue.rule === "image-alt"))
})

test("editing only the description updates the reopened file without changing the pixels", async t => {
  const { read, save, path } = native(t)
  copyFileSync(new URL("../../assets/icon-128.png", import.meta.url), path("icon.png"))
  const data = await save("create", { ...card, layers: [{ kind: "image", file: "icon.png", x: 0, y: 0, width: 128, height: 128 }] })
  const [id] = data.layerIds as string[]
  assert.ok(((await read("lint", { file: card.output })).issues as Data[]).some(issue => issue.rule === "image-alt"))
  const file = "accessible.bleed"
  const altText = "Overlapping pink and orange shapes form the letter B."
  const copy = await save("edit", { file: card.output, nodeId: data.frame, changes: [{ id, altText }], output: file })
  assert.equal(copy.pixelsChanged, false)
  assert.equal(record((await read("node", { file, nodeId: id })).node).alt_text, altText)
  assert.equal((await read("lint", { file })).warnings, 0)
})

test("export honours scaling, maximum edge, MIME and output digests", async t => {
  const { save, read, path } = native(t)
  const file = "sample.bleed"
  const report = await read("preview", { file, renderer: "cpu", includeImage: true, maxEdge: 160 })
  assert.equal(report.mode, "cpu")
  assert.equal(report.width, 160)
  assert.match(String(record(report.thumbnail).dataUrl), /^data:image\/png;base64,/)
  const result = await save("export", { file, scale: 2, maxEdge: 480, output: "page.png" })
  assert.deepEqual(png(readFileSync(path("page.png"))), { width: 480, height: 270 })
  assert.equal(record(result.preview).sha256, result.sha256)
  assert.equal(record(result.preview).scale_clamped, true)
})
test("a 1080 px landscape frame can be previewed, saved and exported within the requested edge", async t => {
  const { save, read, path } = native(t)
  const file = card.output
  const made = await save("create", { ...card, width: 1080, height: 602, includeImage: true })
  const review = record(made.preview)
  assert.ok(Number(review.width) <= 640 && Number(review.width) >= 639)
  const request = { file, nodeId: made.frame, maxEdge: 96 }
  const preview = await read("preview", request)
  assert.ok(Number(preview.width) <= 96 && Number(preview.width) >= 95)
  const exported = await save("export", { ...request, output: "landscape.png" })
  assert.equal(exported.sha256, preview.sha256)
  assert.equal(png(readFileSync(path("landscape.png"))).width, preview.width)
  assert.equal(record(exported.preview).scale_clamped, true)
})

test("a missing node cannot become an unreviewed output", async t => {
  const { handlers, path } = native(t)
  await assert.rejects(run(handlers, "plan_edit", { file: "sample.bleed", output: "missing.bleed", changes: [{ id: "n_1:999", x: 10 }] }), /INPUT_INVALID/)
  assert.equal(existsSync(path("missing.bleed")), false)
})
test("the installed runtime refuses an altered source after rendering", async t => {
  const { handlers, path } = native(t)
  const file = "sample.bleed"
  const plan = await run(handlers, "plan_export", { file, output: "changed.png" })
  writeFileSync(path(file), Buffer.concat([readFileSync(path(file)), Buffer.from("x")]))
  await assert.rejects(run(handlers, "export", {}, { plan }), /PLAN_INVALID/)
  assert.equal(existsSync(path("changed.png")), false)
})
test("explicit browser requests either render with Chromium or fail clearly", async t => {
  const { read } = native(t)
  const info = await read("runtime", {})
  const render = read("preview", { file: "sample.bleed", renderer: "browser" })
  if (!info.browser) await assert.rejects(render, /UNAVAILABLE/)
  else assert.match(String((await render).renderer), /^web(gl2|gpu)$/)
})
