import { crc32, inflateRawSync, inflateSync } from "node:zlib"
import { invalid, record, type Data } from "./runner.ts"

const MiB = 1024 ** 2
const limit = 16 * MiB

function check(test: unknown): asserts test {
  if (!test) invalid("Unsupported or damaged design or image.", "Use a small version 1 Bleed archive with local PNGs, plain layers and Inter text.")
}

/** Only complete, non-interlaced, 8-bit RGB and RGBA PNGs. Bound decoded pixels before inflating. */
export function png(data: Buffer) {
  check(data.length >= 57 && data.length <= limit && data.subarray(0, 8).toString("hex") === "89504e470d0a1a0a")
  const width = data.readUInt32BE(16)
  const height = data.readUInt32BE(20)
  check(width && width <= 4096 && height && height <= 4096 && data[24] === 8 && (data[25] === 2 || data[25] === 6))
  check(!data[26] && !data[27] && !data[28])
  const chunks: Buffer[] = []
  let end = false
  for (let i = 8, count = 0; i < data.length;) {
    check(++count <= 8192 && i + 12 <= data.length)
    const n = data.readUInt32BE(i)
    const name = data.toString("latin1", i + 4, i + 8)
    check(i + n + 12 <= data.length && crc32(data.subarray(i + 4, i + n + 8)) === data.readUInt32BE(i + n + 8))
    if (i === 8) check(name === "IHDR" && n === 13)
    else if (name === "IDAT") chunks.push(data.subarray(i + 8, i + n + 8))
    else if (name === "IEND") {
      check(n === 0 && i + 12 === data.length)
      end = true
    } else check(/^[a-z][A-Za-z]{3}$/.test(name) && !["acTL", "fdAT", "fcTL"].includes(name))
    i += n + 12
  }
  check(end && chunks.length)
  const stride = 1 + width * (data[25] === 2 ? 3 : 4)
  const raw = inflateSync(Buffer.concat(chunks), { maxOutputLength: stride * height })
  check(raw.length === stride * height)
  for (let i = 0; i < raw.length; i += stride) check((raw[i] ?? 5) <= 4)
  return { width, height }
}

// Bleed writes a single-disk archive with a contiguous set of entries. Check the
// directory against each local header. Never unpack names to the filesystem.
function entries(data: Buffer) {
  const end = data.length - 22
  check(end > 72 && data.length <= limit && data.readUInt32LE(end) === 0x06054b50 && !data.readUInt32LE(end + 4) && !data.readUInt16LE(end + 20))
  const count = data.readUInt16LE(end + 10)
  const start = data.readUInt32LE(end + 16)
  check(count <= 512 && count === data.readUInt16LE(end + 8) && start + data.readUInt32LE(end + 12) === end)
  const files = new Map<string, Buffer>()
  let dir = start
  let offset = 0
  let total = 0
  for (let i = 0; i < count; i++) {
    check(dir + 46 <= end && offset + 30 <= start && data.readUInt32LE(dir) === 0x02014b50 && data.readUInt32LE(offset) === 0x04034b50)
    check(offset === data.readUInt32LE(dir + 42) && data.subarray(offset + 4, offset + 30).equals(data.subarray(dir + 6, dir + 32)))
    const method = data.readUInt16LE(offset + 8)
    const compressed = data.readUInt32LE(offset + 18)
    const size = data.readUInt32LE(offset + 22)
    const length = data.readUInt16LE(offset + 26)
    total += size
    check(total <= 32 * MiB && size <= limit && data.readUInt16LE(offset + 6) === 2048 && (method === 0 || method === 8))
    check(!data.readUInt16LE(offset + 28) && !data.readUInt32LE(dir + 32) && length > 0 && length < 256)
    const begin = offset + 30 + length
    check(begin + compressed <= start && data.subarray(offset + 30, begin).equals(data.subarray(dir + 46, dir + 46 + length)))
    const name = data.toString("utf8", offset + 30, begin)
    check(!files.has(name) && /^(?:mimetype|(?:manifest|project\.bleed|tokens|styles|surfaces)\.json|comments\.jsonl|pages\/[^/\\\p{Cc}]+\.jsonl|history\/[\w-]+\.json|tiles\/[a-f0-9]{64}\.bdt|assets\/[a-f0-9]{64}\.png|thumbnail\.png)$/u.test(name))
    const block = data.subarray(begin, begin + compressed)
    const value = method === 0 ? block : inflateRawSync(block, { maxOutputLength: size || 1 })
    check(value.length === size && crc32(value) === data.readUInt32LE(offset + 14))
    files.set(name, value)
    offset = begin + compressed
    dir += 46 + length
  }
  check(offset === start && dir === end && files.get("mimetype")?.toString() === "application/vnd.bleed.document+zip")
  return files
}

function localContent(value: unknown, depth = 0) {
  if (!value || typeof value !== "object") return
  check(depth < 48)
  for (const [key, field] of Object.entries(value)) {
    check(!/^(?:script|code|shader|plugin|remote|url|src|href|html|javascript|external_url|source_url|actions|prototype|__proto__)$/i.test(key))
    if (key === "font_family") check(field === "Inter" || field === "")
    localContent(field, depth + 1)
  }
}

export function document(data: Buffer) {
  const files = entries(data)
  function json(path: string): Data {
    const bytes = files.get(path)
    check(bytes && bytes.length <= 4 * MiB)
    return record(JSON.parse(bytes.toString("utf8")))
  }
  const manifest = json("manifest.json")
  const project = json("project.bleed.json")
  check(manifest.format === "bleed" && manifest.version === 1 && manifest.min_reader_version === 1 && !manifest.has_rules)
  check(project.format === "blood-design" && project.format_version === 1 && project.id === manifest.doc_id)
  check(Array.isArray(manifest.fonts_used) && manifest.fonts_used.every(font => font === "Inter"))
  check(Array.isArray(project.pages) && project.pages.length > 0 && project.pages.length <= 32)
  const pages = new Set(project.pages.map(page => record(page).file))
  check(pages.size === project.pages.length)
  let pixels = 0
  let nodes = 0
  for (const [key, bytes] of files) {
    if (key.endsWith(".png")) {
      const { width, height } = png(bytes)
      pixels += width * height
      check(pixels <= 16 * MiB)
    } else if (key.startsWith("pages/")) {
      check(pages.delete(key) && bytes.length <= 4 * MiB)
      for (const line of bytes.toString("utf8").trim().split("\n")) {
        const node = record(JSON.parse(line))
        check(++nodes <= 2000 && typeof node.kind === "string" && /^(page|frame|group|rect|ellipse|text|pixel|path|line|polygon|star|vector)$/.test(node.kind))
        for (const dim of [node.w, node.h]) if (dim !== undefined) check(typeof dim === "number" && dim >= 0 && dim <= 8192)
        localContent(node)
      }
    } else if (key.endsWith(".json") && !key.startsWith("history/")) localContent(json(key))
  }
  check(!pages.size && manifest.node_count === nodes)
  return { pages: project.pages.length, nodes, assets: manifest.asset_count, masks: manifest.mask_count }
}
