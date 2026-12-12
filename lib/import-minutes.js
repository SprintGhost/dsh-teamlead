/** 读取 dsh-meeting-memo 插件已保存的纪要，抽取 TODO 条目。 */

import { homedir } from 'node:os'
import { join } from 'node:path'
import { readFile, readdir } from 'node:fs/promises'

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/

/** 与 dsh-meeting-memo 的默认 home 保持一致；可用环境变量 MEETING_MINUTES_HOME 覆盖。 */
export function meetingMemoHome() {
  const explicit = process.env.MEETING_MINUTES_HOME || ''
  if (explicit.trim()) return explicit.trim()
  const dshHome = process.env.DSH_HOME || join(homedir(), '.dsh')
  return join(dshHome, 'meeting-memo')
}

function extractTodos(content) {
  const todos = []
  let section = ''
  for (const raw of String(content || '').split('\n')) {
    const line = raw.trim()
    if (line.startsWith('### ')) {
      section = line.slice(4).trim()
      continue
    }
    if (!line.startsWith('- ')) continue
    if (section.toUpperCase().includes('TODO')) {
      const body = line.slice(2).trim().replace(/^\[( |x|X)\]\s*/, '').trim()
      if (body) todos.push(body)
    }
  }
  return todos
}

export async function listMinutesDays(home) {
  try {
    const names = await readdir(join(home, 'minutes'))
    return names.map((n) => n.replace(/\.json$/, '')).filter((n) => DAY_RE.test(n)).sort()
  } catch {
    return []
  }
}

export async function readMinutesTodos(dayRequest) {
  const home = meetingMemoHome()
  const days = await listMinutesDays(home)
  const day = (typeof dayRequest === 'string' && DAY_RE.test(dayRequest.trim()))
    ? dayRequest.trim()
    : (days[days.length - 1] || '')
  if (!day) {
    return { ok: false, error: { code: 'NO_MINUTES', message: `会议纪要插件里还没有任何纪要：${join(home, 'minutes')}` } }
  }
  let doc
  try {
    doc = JSON.parse(await readFile(join(home, 'minutes', `${day}.json`), 'utf8'))
  } catch {
    return { ok: false, error: { code: 'NO_MINUTES', message: `${day} 没有已保存的纪要` } }
  }
  const sessions = (Array.isArray(doc.sessions) ? doc.sessions : []).map((s) => ({
    id: String(s.id ?? ''),
    topic: String(s.topic ?? ''),
    start: s.start,
    end: s.end,
    todos: extractTodos(s.content),
  }))
  const todos = []
  for (const s of sessions) {
    for (const text of s.todos) todos.push({ text, sessionId: s.id, topic: s.topic })
  }
  return { ok: true, day, days, home, sessions, todos, totalTodos: todos.length }
}
