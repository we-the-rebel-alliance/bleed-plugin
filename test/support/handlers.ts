import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { crc32, deflateSync } from "node:zlib"
import type { Bus, BusEmitResult } from "@we-the-rebel-alliance/plugin-contract/bus"
import { createHostExecution, openExecutionJournal } from "@we-the-rebel-alliance/plugin-contract/execution"
import { createHostRegistration, type HostRegistration, type MethodCall } from "@we-the-rebel-alliance/plugin-contract/register"
import { handlersFor } from "../../src/handlers/index.ts"
import type { Call, Studio } from "../../src/provider/runner.ts"

export const scenarios = [
  { id: "bleed.create", plan: "plan_create", commit: "create", input: { title: "Test", width: 64, height: 64, output: "new.bleed" } },
  { id: "bleed.edit", plan: "plan_edit", commit: "edit", input: { file: "sample.bleed", changes: [{ id: "n_1:2", fill: "#3366CC" }], output: "copy.bleed" } },
  { id: "bleed.export", plan: "plan_export", commit: "export", input: { file: "sample.bleed", output: "sample.png" } },
] as const
export const design = readFileSync(new URL("./sample.bleed", import.meta.url))

function chunk(name: string, data: Buffer) {
  const b = Buffer.alloc(12 + data.length)
  b.writeUInt32BE(data.length, 0)
  b.write(name, 4)
  data.copy(b, 8)
  b.writeUInt32BE(crc32(b.subarray(4, -4)), b.length - 4)
  return b
}
export function testPng(width: number, height: number, level = -1) {
  const header = Buffer.from("00000000000000000802000000", "hex")
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  return Buffer.concat([Buffer.from("89504e470d0a1a0a", "hex"), chunk("IHDR", header),
    chunk("IDAT", deflateSync(Buffer.alloc(height * (width * 3 + 1)), { level })), chunk("IEND", Buffer.alloc(0))])
}
export const png = testPng(64, 64)
export const fake: Studio = {
  async ready() { return { release: "0.1.0-alpha.14", browser: false } },
  async create(job) { writeFileSync(join(job.dir, "blank.bleed"), design) },
  async session(job, name, _renderer, work) {
    const call: Call = async method => {
      if (method === "doc_info") return { active_page: "n_1:1" }
      if (method === "node_get") return { node: { id: "n_1:2", kind: "rect" } }
      if (method === "asset_put_base64") return { node_id: "n_1:3" }
      if (method === "lint_check") return { errors: 0, warnings: 0 }
      if (method === "render_png") return { format: "image/png", renderer: "cpu", width: 64, height: 64, image: png.toString("base64") }
      return { id: "n_1:2" }
    }
    const result = await work(call)
    if (name !== "draft.bleed") writeFileSync(join(job.dir, "draft.bleed"), design)
    return result
  },
}
export function createTempWorkspace(prefix = "bleed-test-") {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  writeFileSync(join(dir, "sample.bleed"), design)
  return { dir, workspace: dir, cleanup: () => rmSync(dir, { recursive: true, force: true }) }
}

export function runtimeFor(workspace: string) {
  return { handlers: handlersFor(workspace, fake, "2.6.7") }
}

/** A trusted-loader registrar with a disposable host execution capability, for tests only. */
export function createHostRegistrar(): {
  readonly register: HostRegistration["register"]
  readonly cleanup: () => void
} {
  const dir = mkdtempSync(join(tmpdir(), "bleed-plugin-host-"))
  const journal = openExecutionJournal({ path: join(dir, "execution.sqlite") })
  const execution = createHostExecution({
    journal,
    authorize(request) {
      return {
        operationId: `op:test-host:${request.method}:${request.planId ?? "call"}`,
        package: request.package,
        principal: { actor: { kind: "person", id: "person:test" } },
        credential: `credential:${request.account}`,
        policyVersion: "policy:test:1",
        authority: { access: "all", grantRev: 1 },
        authorityExpiresAt: 4_102_444_800_000,
        targets: { account: request.account, resource: request.action ?? "plugin" },
      }
    },
  })
  const registrar = createHostRegistration({
    execution,
    authenticateInvocation(request) {
      return {
        sessionID: request.claimedSessionID,
        agent: "build",
        consumer: request.claimedConsumer ?? "build",
        messageID: "msg_rpc",
      }
    },
  })
  return {
    register: registrar.register,
    cleanup() {
      journal.close()
      rmSync(dir, { recursive: true, force: true })
    },
  }
}

/** Point telemetry at a disposable data root so tests never touch an active host's plugin store. */
export function isolateTelemetry(): () => void {
  const dir = mkdtempSync(join(tmpdir(), "bleed-plugin-telemetry-"))
  const previous = process.env.XDG_DATA_HOME
  process.env.XDG_DATA_HOME = dir
  return () => {
    if (previous === undefined) delete process.env.XDG_DATA_HOME
    else process.env.XDG_DATA_HOME = previous
    rmSync(dir, { recursive: true, force: true })
  }
}

export function recordingBus(): { readonly bus: Bus; readonly emitted: Array<{ readonly event: string; readonly data: unknown }> } {
  const emitted: Array<{ readonly event: string; readonly data: unknown }> = []
  const bus: Bus = {
    name: "bleed",
    async emit(event, data): Promise<BusEmitResult> {
      emitted.push({ event, data })
      return { ok: true }
    },
  }
  return { bus, emitted }
}

export function callFor(options: { readonly bus?: Bus; readonly plan?: unknown; readonly signal?: AbortSignal } = {}): MethodCall {
  return {
    sessionID: "ses_test",
    agent: "build",
    messageID: "msg_test",
    id: "call_test",
    signal: options.signal ?? new AbortController().signal,
    progress: async () => undefined,
    account: "default",
    bus: options.bus ?? recordingBus().bus,
    unguardedAgents: async () => ({ ok: true, agents: [] }),
    door: "codemode",
    traceparent: "00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01",
    ...(options.plan === undefined ? {} : { plan: options.plan }),
  }
}

export function run(
  handlers: ReturnType<typeof handlersFor>,
  method: string,
  input: Readonly<Record<string, unknown>>,
  options: { readonly bus?: Bus; readonly plan?: unknown; readonly signal?: AbortSignal } = {},
): Promise<unknown> {
  const handler = handlers[method]
  if (handler === undefined) throw new Error(`missing handler ${method}`)
  return handler.run(input, callFor(options))
}
