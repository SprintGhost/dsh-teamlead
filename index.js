/** dsh-teamlead Host half: 团队四象限 + 会议纪要导入 + 工作日提醒 + 侧栏 API + 飞书 Base 同步。 */

import { dirname } from 'node:path'
import { createStore, resolveDataFile, resolveFeishuFile } from './lib/store.js'
import {
  createTeamTaskTool,
  createImportMinutesTool,
  createDigestTool,
  createNotifyTool,
  createSyncTool,
} from './lib/tool.js'
import { startReminder } from './lib/reminder.js'
import { initTable, pullRecords, pushTasks, ping, loadState, saveState } from './lib/feishu.js'

export const name = 'dsh-teamlead'
export const inject = ['webServer', 'connection', 'tools']

const STATUS = { 'invalid-input': 400, 'not-found': 404, 'io-error': 500 }

function writeJson(res, status, body) {
  const text = JSON.stringify(body)
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
  res.end(text)
}

async function readJson(req) {
  const chunks = []
  for await (const chunk of req) chunks.push(chunk)
  if (chunks.length === 0) return {}
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    return {}
  }
}

function resolveReminder(config) {
  const r = config && typeof config === 'object' && config.reminder && typeof config.reminder === 'object' ? config.reminder : {}
  const smtp = r.smtp && typeof r.smtp === 'object' ? r.smtp : {}
  return {
    enabled: r.enabled === true,
    time: typeof r.time === 'string' && r.time.trim() ? r.time.trim() : '09:00',
    smtp: {
      host: typeof smtp.host === 'string' && smtp.host.trim() ? smtp.host.trim() : 'smtp.qq.com',
      port: Number.isInteger(smtp.port) ? smtp.port : 465,
      secure: smtp.secure !== false,
      user: typeof smtp.user === 'string' ? smtp.user : '',
      password: typeof smtp.password === 'string' ? smtp.password : '',
      from: typeof smtp.from === 'string' ? smtp.from : '',
      to: typeof smtp.to === 'string' ? smtp.to : '',
    },
  }
}

function createApi(store, storeReady, feishu) {
  return {
    list: (body) => store.list(body ?? {}),
    add: (body) => store.add(body ?? {}),
    update: (body) => store.update(body?.id, { quadrant: body?.quadrant }),
    chase: (body) => store.chase(body?.id),
    complete: (body) => store.complete(body?.id, body?.done !== false),
    remove: (body) => store.remove(body?.id),
    feishu_ping: async () => await ping({ config: feishu.config }),
    feishu_init: async () => {
      const next = await initTable({ config: feishu.config, state: feishu.state })
      feishu.state = next
      await saveState(feishu.file, next)
      return { state: next }
    },
    sync_pull: async () => {
      await storeReady
      const remote = await pullRecords({ config: feishu.config, state: feishu.state })
      const res = await store.mergeRemote(remote)
      return { ...res, remote: remote.length }
    },
    sync_push: async () => {
      await storeReady
      const r = await pushTasks({ config: feishu.config, state: feishu.state, tasks: store.snapshot().tasks })
      return r
    },
  }
}

export function apply(ctx, config = {}) {
  const dataFile = resolveDataFile(config.dataPath)
  const store = createStore({ file: dataFile })
  const ready = store.load()
  void ready.catch(() => {})

  const feishuFile = resolveFeishuFile(config.feishuPath)
  const feishu = { config, file: feishuFile, state: {} }
  const feishuReady = loadState(feishuFile).then((s) => { feishu.state = s }).catch(() => {})

  const reminder = resolveReminder(config)
  const api = createApi(store, feishuReady, feishu)

  ctx.effect(() => ctx.webServer.register({
    kind: 'prefix',
    path: '/teamlead/api',
    handler: async (req, res) => {
      if (ctx.connection.requestRejection(req) !== undefined) {
        writeJson(res, 403, { ok: false, error: { code: 'forbidden', message: 'forbidden' } })
        return
      }
      if (req.method !== 'POST') {
        writeJson(res, 405, { ok: false, error: { code: 'method', message: '只支持 POST' } })
        return
      }
      const pathname = new URL(req.url ?? '/', 'http://dsh.internal').pathname
      const prefix = '/teamlead/api/'
      const method = pathname.startsWith(prefix) ? pathname.slice(prefix.length) : ''
      if (method === '' || method.includes('/') || !Object.hasOwn(api, method)) {
        writeJson(res, 404, { ok: false, error: { code: 'not-found', message: '未知接口' } })
        return
      }
      try {
        await ready
        const body = await readJson(req)
        const result = await api[method](body)
        writeJson(res, 200, { ok: true, result })
      } catch (err) {
        const code = err?.code ?? 'internal'
        writeJson(res, STATUS[code] ?? 500, { ok: false, error: { code, message: err?.message ?? '操作失败' } })
      }
    },
  }), 'dsh-teamlead: http')

  ctx.effect(() => ctx.tools.register(createTeamTaskTool(store, ready)), 'dsh-teamlead: team-task')
  ctx.effect(() => ctx.tools.register(createImportMinutesTool(store, ready)), 'dsh-teamlead: import-minutes')
  ctx.effect(() => ctx.tools.register(createDigestTool(store, ready)), 'dsh-teamlead: digest')
  ctx.effect(() => ctx.tools.register(createNotifyTool(store, ready, () => reminder.smtp)), 'dsh-teamlead: notify')
  ctx.effect(() => ctx.tools.register(createSyncTool(store, feishuReady, feishu)), 'dsh-teamlead: sync')

  ctx.effect(() => startReminder(store, reminder, dirname(dataFile)), 'dsh-teamlead: reminder')
  ctx.effect(() => () => { void store.close() }, 'dsh-teamlead: store')
}
