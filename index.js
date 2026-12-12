/** dsh-teamlead Host half: 他人任务池 + 会议纪要待办导入 + 工作日追溯提醒 + 侧栏 API。 */

import { dirname } from 'node:path'
import { createStore, resolveDataFile } from './lib/store.js'
import {
  createTeamTaskTool,
  createImportMinutesTool,
  createDigestTool,
  createNotifyTool,
} from './lib/tool.js'
import { startReminder } from './lib/reminder.js'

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

function createApi(store) {
  return {
    list: (body) => store.list(body ?? {}),
    add: (body) => store.add(body ?? {}),
    chase: (body) => store.chase(body?.id),
    complete: (body) => store.complete(body?.id, body?.done !== false),
    remove: (body) => store.remove(body?.id),
  }
}

export function apply(ctx, config = {}) {
  const dataFile = resolveDataFile(config.dataPath)
  const store = createStore({ file: dataFile })
  const ready = store.load()
  void ready.catch(() => {})

  const reminder = resolveReminder(config)
  const api = createApi(store)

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

  ctx.effect(() => startReminder(store, reminder, dirname(dataFile)), 'dsh-teamlead: reminder')
  ctx.effect(() => () => { void store.close() }, 'dsh-teamlead: store')
}
