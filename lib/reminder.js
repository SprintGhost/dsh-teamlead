/** 工作日追溯提醒：每分钟巡检，到点 + 工作日 + 未发过 → 发摘要邮件。 */

import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { todayKey } from './store.js'
import { loadWorkdayTables, isWorkday } from './workday.js'
import { sendMail } from './mailer.js'
import { buildDigest, renderDigestText } from './digest.js'

export function startReminder(store, reminder, dataDir) {
  if (!reminder.enabled) return () => {}
  let tables = { holidays: new Set(), makeups: new Set() }
  let lastSentDay = ''
  const stateFile = join(dataDir, 'reminder.json')

  async function readState() {
    try {
      const raw = JSON.parse(await readFile(stateFile, 'utf8'))
      lastSentDay = typeof raw.lastSentDay === 'string' ? raw.lastSentDay : ''
    } catch { /* 首次无状态 */ }
  }

  async function writeState() {
    try {
      await mkdir(dataDir, { recursive: true })
      await writeFile(stateFile, JSON.stringify({ lastSentDay }, null, 2), 'utf8')
    } catch { /* 落盘失败不致命 */ }
  }

  async function reloadTables() {
    tables = await loadWorkdayTables()
  }

  async function tick() {
    const now = new Date()
    const date = todayKey(now)
    const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
    if (hhmm < reminder.time) return
    if (lastSentDay === date) return
    if (!isWorkday(date, tables)) return
    const smtp = reminder.smtp
    if (!smtp.user || !smtp.password || !smtp.to) return
    const digest = buildDigest(store.snapshot().tasks, date)
    const text = renderDigestText(digest)
    try {
      await sendMail(smtp, { subject: `[团队待办] ${date} 工作日提醒`, text })
      lastSentDay = date
      await writeState()
    } catch (error) {
      console.warn('[dsh-teamlead] 提醒邮件发送失败：', error?.message ?? error)
    }
  }

  void Promise.all([readState(), reloadTables()]).catch(() => {})
  const timer = setInterval(() => { void tick().catch(() => {}) }, 60_000)
  const refresh = setInterval(() => { void reloadTables().catch(() => {}) }, 6 * 60 * 60 * 1000)
  return () => {
    clearInterval(timer)
    clearInterval(refresh)
  }
}
