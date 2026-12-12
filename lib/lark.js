/** 调飞书官方 lark-cli：定位可执行文件 + 执行 + 解析 JSON/NDJSON 输出。 */

import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'

function dshHome() {
  return process.env.DSH_PROFILE_DIR || process.env.DSH_HOME || join(process.env.USERPROFILE || process.cwd(), '.dsh')
}

/** 候选路径：配置 > PATH(lark-cli/lark) > 插件托管前缀。 */
export function resolveLarkBin(config = {}) {
  const feishu = config.feishu && typeof config.feishu === 'object' ? config.feishu : {}
  const configured = typeof feishu.larkBin === 'string' ? feishu.larkBin.trim() : ''
  if (configured) return { bin: configured, source: 'config' }
  const exe = process.platform === 'win32' ? 'lark-cli.exe' : 'lark-cli'
  const managed = join(dshHome(), 'lark-cli', 'node_modules', '@larksuite', 'cli', 'bin', exe)
  if (existsSync(managed)) return { bin: managed, source: 'managed' }
  return { bin: process.platform === 'win32' ? 'lark-cli' : 'lark-cli', source: 'path' }
}

export function runLark(bin, args, { timeoutMs = 120000, cwd } = {}) {
  return new Promise((resolve) => {
    let stdout = ''
    let stderr = ''
    let settled = false
    const finish = (code, spawnError) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve({ code, stdout, stderr, spawnError: spawnError ?? null })
    }
    let child
    try {
      child = spawn(bin, args, { cwd: cwd || undefined, windowsHide: true })
    } catch (error) {
      finish(-1, error instanceof Error ? error.message : String(error))
      return
    }
    const timer = setTimeout(() => {
      try { child.kill() } catch { /* ignore */ }
      finish(-1, 'timeout')
    }, timeoutMs)
    child.stdout?.on('data', (c) => { stdout += c })
    child.stderr?.on('data', (c) => { stderr += c })
    child.on('error', (e) => finish(-1, e.message))
    child.on('close', (code) => finish(code ?? -1, null))
  })
}

function lastJsonObject(text) {
  const t = String(text || '')
  const start = t.indexOf('{')
  if (start === -1) return null
  try { return JSON.parse(t.slice(start)) } catch { return null }
}

export { lastJsonObject }

export function parseJsonOutput(result) {
  if (!result) return null
  return lastJsonObject(result.stdout) ?? lastJsonObject(result.stderr)
}

export function parseNdjsonOutput(result) {
  const t = String(result?.stdout || '')
  const rows = []
  for (const line of t.split(/\r?\n/)) {
    const s = line.trim()
    if (!s) continue
    try { rows.push(JSON.parse(s)) } catch { /* skip non-json lines */ }
  }
  return rows
}
