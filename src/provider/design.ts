import { randomUUID } from "node:crypto"
import { lstat, readFile, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { digest, type Job, stale } from "../workspace.ts"
import { document, png } from "./formats.ts"
import { type Call, type Data, invalid, record, type Renderer, type Studio, unavailable } from "./runner.ts"

const MiB = 1024 ** 2
const plain = (input: Data, keys: string[]) => Object.fromEntries(keys.filter(k => input[k] !== undefined).map(k => [k, input[k]]))
function id(value: unknown): string {
  if (typeof value !== "string" || !/^n_[0-9]+:[0-9]+$/.test(value)) invalid("Expected an exact node or page ID from this design.")
  return value
}
function target(input: Data): Data {
  if (input.nodeId && input.pageId) invalid("Choose either a node or a page.")
  if (input.nodeId) return { node_id: id(input.nodeId) }
  if (input.pageId) return { page_id: id(input.pageId) }
  return {}
}
function colour(value: unknown): string {
  if (typeof value !== "string" || !/^#[a-fA-F0-9]{6}$/.test(value)) invalid("Use a solid #RRGGBB colour.")
  return value.toUpperCase()
}
function list(value: unknown) {
  return Array.isArray(value) ? value.map(record) : []
}
async function bounded(job: Job, name: string) {
  const path = join(job.dir, name)
  const info = await lstat(path)
  if (!info.isFile() || !info.size || info.size > 16 * MiB) invalid("The staged file is empty or over 16 MiB.")
  return readFile(path)
}
async function open(job: Job, file: unknown) {
  const name = await job.stage(file, [".bleed"])
  const data = await bounded(job, name)
  return { name, summary: { ...document(data), sha256: digest(data), bytes: data.length } }
}
async function renderer(job: Job, cli: Studio, input: Data): Promise<Renderer> {
  const { browser } = await cli.ready(job.signal)
  if (!browser && input.renderer === "browser") unavailable("No Chromium executable was configured.", "Install with --chrome for browser previews and exports.")
  return browser && input.renderer !== "cpu" ? "browser" : "cpu"
}
function concise(value: Data) {
  if (Buffer.byteLength(JSON.stringify(value)) > 256 * 1024) invalid("Report exceeds 256 KiB.", "Narrow the search, page or layer and reduce depth.")
  return value
}
async function render(call: Call, mode: Renderer, input: Data, edge: number) {
  const scope = target(input)
  async function request(maxEdge: number): Promise<Data & { image: string }> {
    const result = await call("render_png", { ...scope, max_edge: maxEdge, scale: input.scale ?? 1 })
    if (typeof result.image !== "string" || result.format !== "image/png" ||
      (mode === "cpu" ? result.renderer !== "cpu" : !["webgl2", "webgpu", "browser"].includes(String(result.renderer)))) {
      unavailable("Bleed did not return the requested renderer and image.")
    }
    return { ...result, image: result.image }
  }
  async function frame(maxEdge: number) {
    let result = await request(maxEdge)
    // The browser can round a clamped scale up, then round the canvas up again.
    // Discard a one-pixel overshoot and render once more with one pixel of headroom.
    if (mode === "browser" && result.scale_clamped === true && typeof result.width === "number" &&
      typeof result.height === "number" && Math.max(result.width, result.height) === maxEdge + 1) {
      result = await request(maxEdge - 1)
    }
    const bytes = Buffer.from(result.image, "base64")
    const size = png(bytes)
    if (result.width !== size.width || result.height !== size.height || Math.max(size.width, size.height) > maxEdge) {
      invalid("Unexpected PNG dimensions.", "Check the frame size and try a smaller scale or maximum edge.")
    }
    return { bytes, result, size }
  }
  const { bytes, result } = await frame(edge)
  const report: Data = {
    ...plain(result, ["node_id", "page_id", "bounds", "width", "height", "scale", "scale_clamped", "warning", "renderer"]),
    sha256: digest(bytes), bytes: bytes.length, mode,
    ...(mode === "cpu" ? { typography: "Approximate. Check text with the browser renderer." } : {}),
  }
  if (input.includeImage === true) {
    const small = bytes.length <= 48 * 1024 ? { bytes, size: png(bytes) } : await frame(96)
    report.thumbnail = { ...small.size, dataUrl: `data:image/png;base64,${small.bytes.toString("base64")}` }
  }
  return { report, bytes }
}

export async function read(job: Job, cli: Studio, method: string, input: Data) {
  if (method === "runtime") {
    const ready = await cli.ready(job.signal)
    return { ...ready, defaultRenderer: ready.browser ? "browser" : "cpu", formats: ["Bleed v1", "8-bit RGB or RGBA PNG"], maxInputMiB: 16 }
  }
  const { name, summary } = await open(job, input.file)
  const mode = method === "preview" ? await renderer(job, cli, input) : "cpu"
  return cli.session(job, name, mode, async call => {
    const scope = target(input)
    if (method === "inspect") return concise({ ...summary, document: await call("doc_info") })
    if (method === "preview") return (await render(call, mode, input, Number(input.maxEdge ?? 640))).report
    if (method === "node") return concise(await call("node_get", { id: id(input.nodeId) }))
    if (method === "lint") return concise(await call("lint_check", scope))
    if (method === "layers") return concise(await call("tree_get", { id: scope.node_id, page_id: scope.page_id,
      depth: input.depth ?? 3, include_hidden: input.includeHidden ?? false }))
    if (method === "find") return concise(await call("tree_find", { ...scope, ...plain(input, ["name", "kind", "text", "visible", "offset"]),
      limit: input.limit ?? 50, within: input.within ? id(input.within) : undefined, fill: input.fill ? colour(input.fill) : undefined }))
    invalid("Unknown read operation.")
  })
}

function box(layer: Data) {
  const values = plain(layer, ["x", "y", "name", "radius", "opacity", "visible"])
  if (layer.altText !== undefined) values.alt_text = layer.altText
  if (layer.width !== undefined) values.w = layer.width
  if (layer.height !== undefined) values.h = layer.height
  return values
}
function checkLayer(layer: Data, kind: unknown) {
  if (layer.altText !== undefined) {
    if (!layer.id && kind !== "image") invalid("Add altText when placing an image.")
    if (typeof layer.altText !== "string" || !layer.altText.trim() || /\p{Cc}/u.test(layer.altText)) invalid("Use a non-blank, single-line layer description.")
  }
  if (layer.radius !== undefined && kind !== "rect" && kind !== "frame") invalid("Only rectangles and frames accept a radius.")
  if (kind !== "text" && (layer.text !== undefined || layer.fontWeight !== undefined || layer.fontSize !== undefined)) invalid("Only text layers have text controls.")
  if (kind !== "image" && (layer.file || layer.fade)) invalid("Only an image layer can use a PNG or fade.")
  if (layer.fill !== undefined && (kind === "image" || kind === "pixel")) invalid("Image and pixel layers cannot take a solid fill.")
  if (typeof layer.name === "string" && /\p{Cc}/u.test(layer.name)) invalid("Use a single-line layer name.")
}
async function change(call: Call, layer: Data) {
  const ref = id(layer.id)
  if (Object.keys(layer).length < 2) invalid("Give a property to change with each node ID.")
  const old = record((await call("node_get", { id: ref })).node)
  if (old.locked || old.kind === "page") invalid("Choose an unlocked layer, frame or group.")
  checkLayer(layer, old.kind)
  const patch = box(layer)
  if (old.kind === "text" && (layer.text !== undefined || layer.fontWeight || layer.fontSize || layer.fill)) {
    const text = record(old.text)
    if (list(text.runs).length) invalid("Editing mixed text styles is unsupported.")
    await call("text_set", { id: ref, text: layer.text ?? text.content, font_size: layer.fontSize, font_weight: layer.fontWeight,
      color: layer.fill ? colour(layer.fill) : undefined })
  } else if (layer.fill) patch.fill = colour(layer.fill)
  if (Object.keys(patch).length) await call("node_update", { id: ref, ...patch })
  return ref
}

async function add(job: Job, call: Call, layer: Data, parent: string, budget: { pixels: number; bytes: number }) {
  const kind = layer.kind
  checkLayer(layer, kind)
  if (kind === "image") {
    const name = await job.stage(layer.file, [".png"])
    const data = await bounded(job, name)
    const source = png(data)
    budget.pixels += Math.max(source.width * source.height, Number(layer.width) * Number(layer.height))
    budget.bytes += data.length
    if (budget.pixels > 16 * MiB || budget.bytes > 16 * MiB || data.length > 4 * MiB) invalid("Use smaller PNGs: 4 MiB each and 16 MiB or 16 megapixels across placements.")
    const asset = await call("asset_put_base64", { name: "image.png", mime: "image/png", data: data.toString("base64"), place: true,
      parent, x: layer.x, y: layer.y, w: source.width, h: source.height })
    const ref = id(asset.node_id)
    await call("node_update", { id: ref, ...box(layer) })
    if (layer.fade) {
      const raster = await call("pixel_rasterize", { id: ref })
      if (raster.pending) invalid("The image could not be rasterised in this session.")
      const right = layer.fade === "right"
      const mask = await call("mask_gradient", { node_id: ref, normalized: true, shape: "linear", op: "replace",
        x0: right ? 0 : 0.5, y0: right ? 0.5 : 0, x1: right ? 1 : 0.5, y1: right ? 0.5 : 1, from: 255, to: 0 })
      if (!mask.has_mask) invalid("The fade mask was not applied.")
    }
    return ref
  }
  if (kind !== "rect" && kind !== "ellipse" && kind !== "text") invalid("Choose a rectangle, ellipse, text or image.")
  if (kind === "text" && !layer.text) invalid("Give each text layer its content.")
  const typography = kind === "text" ? { text: layer.text, font_family: "Inter", font_size: layer.fontSize ?? 24, font_weight: layer.fontWeight ?? 400 } : {}
  const made = await call("node_create", { kind, parent, ...box(layer), ...typography, fill: colour(layer.fill ?? "#172443") })
  return id(made.id)
}

async function prepare(job: Job, cli: Studio, method: string, input: Data) {
  const mode = await renderer(job, cli, input)
  const creating = method === "create"
  let name = "blank.bleed"
  if (creating) {
    if (typeof input.title !== "string" || !input.title.trim() || /^-|\p{Cc}/u.test(input.title)) invalid("Use a plain title without a leading dash.")
    await cli.create(job, input.title)
  } else name = (await open(job, input.file)).name
  if (method === "export") {
    const rendered = await cli.session(job, name, mode, call => render(call, mode, input, Number(input.maxEdge ?? 4096)))
    return { bytes: rendered.bytes, details: { preview: rendered.report } }
  }
  const changes = list(input.changes)
  const additions = list(creating ? input.layers : input.additions)
  if (!creating && !changes.length && !additions.length) invalid("Give at least one change or addition.")
  if (new Set(changes.map(item => item.id)).size !== changes.length) invalid("Combine changes to the same layer.")
  const ids: string[] = []
  let frame: string | undefined
  let before: Data | undefined
  const review: Data = { ...input, scale: 1 }
  await cli.session(job, name, mode, async call => {
    if (creating) {
      frame = id((await call("node_create", { kind: "frame", name: input.title, x: 0, y: 0, w: input.width, h: input.height,
        fill: colour(input.background ?? "#FFFFFF"), clip: true })).id)
      review.nodeId = frame
    } else {
      before = (await render(call, mode, review, 640)).report
    }
    const info = await call("doc_info")
    const parent = frame ?? id(input.pageId ?? info.active_page)
    for (const layer of changes) ids.push(await change(call, layer))
    const budget = { pixels: 0, bytes: 0 }
    for (const layer of additions) ids.push(await add(job, call, layer, layer.parent ? id(layer.parent) : parent, budget))
  })
  // The CLI writes on clean EOF. Reopen what it wrote, then render the persisted result.
  const bytes = await bounded(job, "draft.bleed")
  const summary = document(bytes)
  const details = await cli.session(job, "draft.bleed", mode, async call => {
    const preview = (await render(call, mode, review, 640)).report
    const lint = await call("lint_check", { page_id: preview.page_id })
    return {
      ...summary, ...(frame ? { frame } : {}), layerIds: ids, changed: changes.length, added: additions.length,
      ...(before ? { before, pixelsChanged: before.sha256 !== preview.sha256 } : {}),
      preview, lint: plain(lint, ["page_id", "checked_nodes", "errors", "warnings", "infos"]),
    }
  })
  return { bytes, details }
}

export type Plan = { key: string }
type Pending = { bytes: Buffer; output: { operation: string; outputPath: string; result: { sha256: string } }
  sources: Record<string, string>; expires: number; timer: NodeJS.Timeout }

/** Bleed assigns document IDs and history times. Keep the exact reviewed bytes in this host instance. */
export function previews(cli: Studio) {
  const pending = new Map<string, Pending>()
  function discard(key: string) {
    const held = pending.get(key)
    if (held) clearTimeout(held.timer)
    pending.delete(key)
  }
  return async (job: Job, method: string, input: Data, plan?: Plan) => {
    const type = method === "export" ? ".png" : ".bleed"
    if (plan) {
      const held = pending.get(plan.key)
      if (!held || held.output.operation !== method || held.expires <= Date.now()) stale()
      discard(plan.key)
      const { output, sources, bytes } = held
      await job.destination(output.outputPath, [type])
      for (const [file, hash] of Object.entries(sources)) {
        await job.stage(file, [".bleed", ".png"])
        if (job.inputs.get(file)?.sha256 !== hash) stale()
      }
      const staged = join(job.dir, `save${type}`)
      await writeFile(staged, bytes, { flag: "wx", mode: 0o600 })
      await job.publish(staged, output.outputPath, output.result.sha256)
      return { output, trust: "untrusted" }
    }
    const outputPath = await job.destination(input.output, [type])
    const { bytes, details } = await prepare(job, cli, method, input)
    const sha256 = digest(bytes)
    const output = { operation: method, outputPath, result: { sha256, bytes: bytes.length, ...details } }
    concise(output)
    const key = randomUUID()
    let total = bytes.length
    for (const item of pending.values()) total += item.bytes.length
    for (const [old, item] of pending) {
      if (pending.size < 12 && total <= 64 * MiB) break
      total -= item.bytes.length
      discard(old)
    }
    const ttl = 5 * 60 * 1000
    pending.set(key, { output: structuredClone(output), bytes, sources: job.fingerprints(), expires: Date.now() + ttl, timer: setTimeout(() => discard(key), ttl).unref() })
    const preview = details.preview
    const changes = [`Create ${outputPath} (${bytes.length} bytes). No replacement.`,
      `Reviewed ${preview.width} x ${preview.height} px with ${preview.renderer}. SHA-256 of file: ${sha256}.`]
    if ("changed" in details) changes.push(`${details.changed} layers revised, ${details.added} added. The source stays unchanged.`)
    return { method, changes, output, payload: { key }, cost: "Local processing and disk only. No service fee.", trust: "untrusted" }
  }
}
