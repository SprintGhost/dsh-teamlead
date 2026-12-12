/** File-backed 统一任务 store：自建四象限任务 + 他人任务池，同一份 JSON 文档，原子写入。 */

import { mkdir, readFile, writeFile, rename } from 'node:fs/promises'
import { dirname, join } from 'node:path'

const DOC_VERSION = 2
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const OWNERS = new Set(['self', 'other'])
const QUADRANTS = new Set(['urgent_important', 'important_not_urgent', 'urgent_not_important', 'neither'])

export class TeamError extends Error {
  constructor(code, message) {
    super(message)
    this.name = 'TeamError'
    this.code = code
  }
}

export function todayKey(now = new Date()) {
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function newId() {
  return `tt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`
}

function asText(value) {
  return typeof value === 'string' ? value.trim() : ''
}

function normalizeSource(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  return {
    type: asText(raw.type) || 'chat',
    day: asText(raw.day),
    ref: asText(raw.ref),
  }
}

function normalizeQuadrant(raw) {
  const v = asText(raw)
  return QUADRANTS.has(v) ? v : null
}

function normalizeOwner(raw) {
  const v = asText(raw)
  return OWNERS.has(v) ? v : 'other'
}

function normalizeAdd(raw) {
  const r = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}
  const title = asText(r.title)
  if (!title) throw new TeamError('invalid-input', 'title 必填')
  const dueDate = asText(r.dueDate)
  if (dueDate && !DATE_RE.test(dueDate)) throw new TeamError('invalid-input', 'dueDate 格式应为 YYYY-MM-DD')
  const owner = normalizeOwner(r.owner)
  const now = new Date().toISOString()
  return {
    id: newId(),
    owner,
    title,
    quadrant: normalizeQuadrant(r.quadrant),
    assignee: asText(r.assignee) || (owner === 'self' ? '我' : '未指定'),
    requester: asText(r.requester) || (owner === 'self' ? '我' : '我'),
    dueDate: dueDate || '',
    status: 'todo',
    source: normalizeSource(r.source),
    notes: asText(r.notes),
    chaseCount: 0,
    lastChase: '',
    feishuRecordId: '',
    createdAt: now,
    updatedAt: now,
    doneAt: '',
  }
}

const PATCHABLE = new Set(['owner', 'title', 'quadrant', 'assignee', 'requester', 'dueDate', 'status', 'source', 'notes'])

function applyPatch(task, patch) {
  const p = patch && typeof patch === 'object' && !Array.isArray(patch) ? patch : {}
  const out = { ...task }
  for (const key of PATCHABLE) {
    if (!Object.prototype.hasOwnProperty.call(p, key)) continue
    if (key === 'dueDate') {
      const v = asText(p.dueDate)
      if (v && !DATE_RE.test(v)) throw new TeamError('invalid-input', 'dueDate 格式应为 YYYY-MM-DD')
      out.dueDate = v
    } else if (key === 'status') {
      const v = asText(p.status)
      if (!['todo', 'in-progress', 'done'].includes(v)) throw new TeamError('invalid-input', 'status 只能是 todo / in-progress / done')
      out.status = v
    } else if (key === 'source') {
      out.source = normalizeSource(p.source)
    } else if (key === 'owner') {
      out.owner = normalizeOwner(p.owner)
    } else if (key === 'quadrant') {
      out.quadrant = normalizeQuadrant(p.quadrant)
    } else {
      out[key] = asText(p[key])
    }
  }
  out.updatedAt = new Date().toISOString()
  return out
}

export function resolveDataFile(override) {
  if (typeof override === 'string' && override.trim() !== '') return override
  const base = process.env.DSH_PROFILE_DIR || process.env.DSH_HOME || process.cwd()
  return join(base, 'data', 'teamlead', 'tasks.json')
}

export function resolveFeishuFile(override) {
  if (typeof override === 'string' && override.trim() !== '') return override
  const base = process.env.DSH_PROFILE_DIR || process.env.DSH_HOME || process.cwd()
  return join(base, 'data', 'teamlead', 'feishu.json')
}

function compareTasks(a, b) {
  if ((a.status === 'done') !== (b.status === 'done')) return a.status === 'done' ? 1 : -1
  const ad = a.dueDate || '9999-99-99'
  const bd = b.dueDate || '9999-99-99'
  if (ad !== bd) return ad < bd ? -1 : 1
  return (a.assignee || '').localeCompare(b.assignee || '')
}

function hydrateTask(t) {
  const owner = normalizeOwner(t.owner)
  return {
    id: asText(t.id) || newId(),
    owner,
    title: asText(t.title) || '未命名',
    quadrant: normalizeQuadrant(t.quadrant),
    assignee: asText(t.assignee) || (owner === 'self' ? '我' : '未指定'),
    requester: asText(t.requester) || '我',
    dueDate: asText(t.dueDate),
    status: ['todo', 'in-progress', 'done'].includes(t.status) ? t.status : 'todo',
    source: normalizeSource(t.source),
    notes: asText(t.notes),
    chaseCount: Number.isInteger(t.chaseCount) && t.chaseCount >= 0 ? t.chaseCount : 0,
    lastChase: asText(t.lastChase),
    feishuRecordId: asText(t.feishuRecordId),
    createdAt: asText(t.createdAt),
    updatedAt: asText(t.updatedAt),
    doneAt: asText(t.doneAt),
  }
}

export function createStore({ file }) {
  let tasks = []
  let queue = Promise.resolve()
  let closed = false

  async function persist() {
    const snapshot = JSON.stringify({ version: DOC_VERSION, tasks }, null, 2)
    const write = queue.then(async () => {
      await mkdir(dirname(file), { recursive: true })
      const tmp = `${file}.tmp-${process.pid}-${Date.now()}`
      await writeFile(tmp, snapshot, 'utf8')
      await rename(tmp, file)
    })
    queue = write.catch(() => {})
    await write
  }

  function findIndex(id) {
    return tasks.findIndex((t) => t.id === id)
  }

  function requireIndex(id) {
    const i = findIndex(id)
    if (i === -1) throw new TeamError('not-found', '这条任务不存在')
    return i
  }

  return {
    file: () => file,

    async load() {
      try {
        const raw = await readFile(file, 'utf8')
        const parsed = JSON.parse(raw)
        tasks = Array.isArray(parsed?.tasks)
          ? parsed.tasks.filter((t) => t && typeof t === 'object').map(hydrateTask)
          : []
      } catch (err) {
        if (err && (err.code === 'ENOENT' || err instanceof SyntaxError)) tasks = []
        else throw err
      }
      return { count: tasks.length }
    },

    async list(filter = {}) {
      let items = tasks
      const owner = asText(filter.owner)
      if (owner === 'self' || owner === 'other') items = items.filter((t) => t.owner === owner)
      const status = asText(filter.status)
      if (status === 'open') items = items.filter((t) => t.status !== 'done')
      else if (status) items = items.filter((t) => t.status === status)
      const assignee = asText(filter.assignee)
      if (assignee) items = items.filter((t) => t.assignee === assignee)
      if (filter.overdue === true) {
        const today = todayKey()
        items = items.filter((t) => t.status !== 'done' && t.dueDate && t.dueDate < today)
      }
      const q = asText(filter.q).toLowerCase()
      if (q) {
        items = items.filter((t) =>
          t.title.toLowerCase().includes(q) ||
          t.assignee.toLowerCase().includes(q) ||
          t.notes.toLowerCase().includes(q))
      }
      items = [...items].sort(compareTasks)
      const open = tasks.filter((t) => t.status !== 'done')
      const today = todayKey()
      const overdue = open.filter((t) => t.dueDate && t.dueDate < today).length
      const byAssignee = {}
      for (const t of open.filter((t) => t.owner === 'other')) byAssignee[t.assignee] = (byAssignee[t.assignee] ?? 0) + 1
      const byQuadrant = {}
      for (const t of open.filter((t) => t.owner === 'self')) {
        const key = t.quadrant || 'unclassified'
        byQuadrant[key] = (byQuadrant[key] ?? 0) + 1
      }
      return { items, summary: { open: open.length, overdue, byAssignee, byQuadrant }, total: tasks.length }
    },

    async add(raw) {
      const task = normalizeAdd(raw)
      tasks.push(task)
      await persist()
      return task
    },

    async update(id, patch) {
      const i = requireIndex(id)
      const wasDone = tasks[i].status === 'done'
      const next = applyPatch(tasks[i], patch)
      if (next.status === 'done' && !wasDone) next.doneAt = new Date().toISOString()
      if (next.status !== 'done') next.doneAt = ''
      tasks[i] = next
      await persist()
      return next
    },

    async complete(id, done = true) {
      const i = requireIndex(id)
      const now = new Date().toISOString()
      const next = {
        ...tasks[i],
        status: done !== false ? 'done' : 'todo',
        doneAt: done !== false ? now : '',
        updatedAt: now,
      }
      tasks[i] = next
      await persist()
      return next
    },

    async chase(id) {
      const i = requireIndex(id)
      const now = new Date().toISOString()
      const today = todayKey()
      const next = {
        ...tasks[i],
        chaseCount: (tasks[i].chaseCount ?? 0) + 1,
        lastChase: today,
        updatedAt: now,
      }
      tasks[i] = next
      await persist()
      return { chased: next }
    },

    async remove(id) {
      const i = requireIndex(id)
      tasks.splice(i, 1)
      await persist()
      return { id }
    },

    async replaceAll(nextTasks) {
      tasks = Array.isArray(nextTasks) ? nextTasks.map(hydrateTask) : []
      await persist()
      return { count: tasks.length }
    },

    async mergeRemote(remoteTasks, remoteIds) {
      // 远端为准：按 feishuRecordId / id 对齐；本地未被远端覆盖的保留（push 用）
      const byFeishu = new Map(tasks.filter((t) => t.feishuRecordId).map((t) => [t.feishuRecordId, t]))
      const merged = []
      const seenLocal = new Set()
      for (const r of Array.isArray(remoteTasks) ? remoteTasks : []) {
        const local = r.feishuRecordId ? byFeishu.get(r.feishuRecordId) : null
        const item = hydrateTask(local ? { ...r, id: local.id } : r)
        seenLocal.add(item.id)
        merged.push(item)
      }
      for (const t of tasks) if (!seenLocal.has(t.id)) merged.push(t)
      tasks = merged
      await persist()
      return { count: tasks.length }
    },

    findById: (id) => tasks.find((t) => t.id === id) ?? null,
    findUnsaved: () => tasks.filter((t) => !t.feishuRecordId),
    snapshot() {
      return { tasks: tasks.map((t) => ({ ...t })) }
    },

    async close() {
      if (closed) return
      closed = true
      await queue
    },
  }
}
