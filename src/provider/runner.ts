import { spawn } from "node:child_process"
import { createHash } from "node:crypto"
import { existsSync, lstatSync, readFileSync, readdirSync, realpathSync } from "node:fs"
import { homedir } from "node:os"
import { isAbsolute, join } from "node:path"
import { createInterface } from "node:readline"
import { RegisterError, refusal } from "@we-the-rebel-alliance/plugin-contract/register"
import type { Job } from "../workspace.ts"

export type Data = Record<string, unknown>
export type Renderer = "cpu" | "browser"
type Tool = "doc_info" | "tree_get" | "tree_find" | "node_get" | "node_create" | "node_update" | "text_set" |
  "asset_put_base64" | "pixel_rasterize" | "mask_gradient" | "render_png" | "lint_check"
export type Call = (name: Tool, args?: Data) => Promise<Data>
export interface Studio {
  ready(signal: AbortSignal): Promise<{ release: string; browser: boolean }>
  create(job: Job, title: string): Promise<void>
  session<T>(job: Job, name: string, renderer: Renderer, work: (call: Call) => Promise<T>): Promise<T>
}

export function invalid(message: string, next = "Check file types, layer IDs, dimensions and the output folder."): never {
  throw new RegisterError(refusal("INPUT_INVALID", message, next))
}
export function unavailable(message: string, next = "Check the Linux x64 installation with scripts/install-linux.py and run status."): never {
  throw new RegisterError(refusal("UNAVAILABLE", message, next))
}
export function record(value: unknown): Data {
  if (!value || typeof value !== "object" || Array.isArray(value)) invalid("Expected an object from Bleed.")
  return value as Data
}

const release = "0.1.0-alpha.14"
const executable = "64bb12bacc6334e8265cf9ec7fb43bd76193fe92dfa69f9e1b412aece49eb100"
const bundle = "aa164f9ef92d5390dd69f09efe9e49b9ee5c250392ba64253783947faa961e42"

function privatePath(path: string, directory: boolean) {
  const info = lstatSync(path)
  if (info.uid !== process.getuid?.() || info.mode & 0o077 || (directory ? !info.isDirectory() : !info.isFile())) throw new Error()
  return info
}

/** The executable, distribution and optional browser are operator settings, never request inputs. */
function installed() {
  if (process.platform !== "linux" || process.arch !== "x64") unavailable("This release requires Linux x64.")
  const root = process.env.BLEED_HOME ?? join(homedir(), ".local/share/opencode/runtimes/bleed", release)
  const binary = join(root, "bleed")
  const dist = join(root, "dist")
  try {
    if (!isAbsolute(root) || realpathSync(root) !== root) throw new Error()
    privatePath(root, true)
    const info = privatePath(binary, false)
    if (!(info.mode & 0o100) || info.size !== 32612864 || createHash("sha256").update(readFileSync(binary)).digest("hex") !== executable) throw new Error()
    const hash = createHash("sha256")
    const paths: string[] = []
    let remaining = 43446566
    function walk(dir: string, depth: number) {
      if (depth > 3) throw new Error()
      privatePath(join(dist, dir), true)
      for (const item of readdirSync(join(dist, dir), { withFileTypes: true })) {
        const path = join(dir, item.name)
        if (item.isDirectory()) walk(path, depth + 1)
        else {
          remaining -= privatePath(join(dist, path), false).size
          if (remaining < 0 || paths.length >= 33) throw new Error()
          paths.push(path)
        }
      }
    }
    walk("", 0)
    for (const path of paths.sort()) {
      hash.update(`${path}\0`).update(createHash("sha256").update(readFileSync(join(dist, path))).digest())
    }
    if (hash.digest("hex") !== bundle) throw new Error()
    let chrome: string | undefined
    const config = join(root, "chrome")
    if (existsSync(config)) {
      if (privatePath(config, false).size > 4096) throw new Error()
      chrome = readFileSync(config, "utf8")
      if (!isAbsolute(chrome) || realpathSync(chrome) !== chrome) throw new Error()
      const st = lstatSync(chrome)
      if (!st.isFile() || (st.uid !== 0 && st.uid !== process.getuid?.()) || st.mode & 0o022 || !(st.mode & 0o111)) throw new Error()
    }
    return { binary, chrome, dist }
  } catch {
    unavailable("The private Bleed installation is missing, changed or has unsafe permissions.")
  }
}

// Each operation has its own HOME and working directory. Limit both pipes together.
async function run<T>(job: Job, args: string[], renderer: Renderer, timeout: number, work: (call: Call) => Promise<T>) {
  const { binary, chrome, dist } = installed()
  if (renderer === "browser" && !chrome) unavailable("The browser renderer needs a configured Chromium executable.")
  const cwd = job.dir
  const mcp = args.includes("mcp") && args[0] === "--file"
  if (mcp) args.push("--renderer", renderer, "--dist", dist, "--allow-read", cwd, "--allow-write", cwd)
  const env = { HOME: cwd, TMPDIR: cwd, XDG_CONFIG_HOME: cwd, XDG_CACHE_HOME: cwd, XDG_DATA_HOME: cwd,
    LANG: "C.UTF-8", PATH: "/usr/bin:/bin", BLEED_NO_UPDATE_CHECK: "1", ...(chrome ? { BLEED_CHROME: chrome } : {}) }
  job.signal.throwIfAborted()
  const child = spawn(binary, args, { cwd, env, stdio: ["pipe", "pipe", "pipe"], detached: true })
  const done = new Promise<number | null>(resolve => child.once("close", resolve))
  let stopped = false
  function stop() {
    if (stopped) return
    stopped = true
    if (child.pid && child.exitCode === null) {
      try { process.kill(-child.pid, "SIGKILL") } catch { child.kill("SIGKILL") }
    }
  }
  const timer = setTimeout(stop, timeout)
  job.signal.addEventListener("abort", stop, { once: true })
  let bytes = 0
  const count = (b: Buffer) => {
    bytes += b.length
    if (bytes > 32 * 1024 ** 2) stop()
  }
  child.stdout.on("data", count)
  child.stderr.on("data", count)
  child.once("error", stop)
  child.stdin.once("error", stop)
  const lines = createInterface({ input: child.stdout, crlfDelay: Infinity })
  const replies = lines[Symbol.asyncIterator]()
  let seq = 0
  async function rpc(method: string, params: Data) {
    const id = ++seq
    child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id, method, params })}\n`)
    const line = await replies.next()
    if (line.done || stopped) unavailable("The Bleed process stopped or exceeded a limit.", "Check the renderer and try a smaller design.")
    const reply = record(JSON.parse(line.value))
    if (reply.id !== id || reply.error) unavailable("The Bleed MCP server could not complete a request.")
    return record(reply.result)
  }
  const call: Call = async (name, args = {}) => {
    const response = await rpc("tools/call", { name, arguments: args })
    if (response.isError || !Array.isArray(response.content)) {
      if (name === "render_png" && renderer === "browser") unavailable("Bleed could not render this target in Chromium.", "Check the ID and the installed browser. Try a smaller target.")
      invalid(`Bleed refused ${name}.`, "Check the layer type, IDs, page and dimensions.")
    }
    const text = response.content.find(item => item.type === "text")?.text
    if (typeof text !== "string") unavailable("Bleed returned no report.")
    const body = record(JSON.parse(text))
    if (body.ok === false) invalid(`Bleed refused ${name}.`)
    const result = record(body.result ?? body)
    if (name === "render_png") result.image = response.content.find(item => item.type === "image")?.data
    return result
  }
  try {
    if (mcp) {
      await rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "bleed-plugin", version: "1" } })
      child.stdin.write('{"jsonrpc":"2.0","method":"notifications/initialized","params":{}}\n')
    }
    const result = await work(call)
    child.stdin.end()
    const exit = await done
    if (stopped || exit !== 0) unavailable("Bleed failed to finish the local document.", "Check the file and renderer, or reduce the number of layers.")
    return result
  } finally {
    if (child.exitCode === null) stop()
    await done
    clearTimeout(timer)
    job.signal.removeEventListener("abort", stop)
    lines.close()
  }
}

export function studio(options: Data): Studio {
  const timeout = options.timeoutMs ?? 120000
  if (typeof timeout !== "number" || !Number.isInteger(timeout) || timeout < 1000 || timeout > 180000) invalid("Use timeoutMs from 1000 to 180000.")
  return {
    async ready(signal) {
      signal.throwIfAborted()
      return { release, browser: Boolean(installed().chrome) }
    },
    async create(job, title) {
      await run(job, ["new", "blank.bleed", "--sample", "empty", "--name", title], "cpu", timeout, async () => {})
    },
    session(job, name, renderer, work) {
      return run(job, ["--file", name, "mcp", "--out", name === "draft.bleed" ? "check.bleed" : "draft.bleed"], renderer, timeout, work)
    },
  }
}
