/** 中国法定工作日判断：优先复用 dsh-quadrant-todo 已维护的节假日缓存，缺则退回周一至周五。 */

import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/

function isWeekdayByCalendar(key) {
  const [y, m, d] = key.split('-').map(Number)
  const wd = new Date(y, m - 1, d).getDay()
  return wd !== 0 && wd !== 6
}

/** dsh-quadrant-todo 的节假日缓存路径（只读，尽力而为）。 */
export function holidaysFile() {
  const base = process.env.DSH_PROFILE_DIR || process.env.DSH_HOME || process.cwd()
  return join(base, 'data', 'dsh-todolist', 'holidays.json')
}

export async function loadWorkdayTables() {
  try {
    const raw = JSON.parse(await readFile(holidaysFile(), 'utf8'))
    const holidays = new Set()
    const makeups = new Set()
    for (const year of Object.values(raw?.years ?? {})) {
      for (const d of year?.holiday ?? []) if (typeof d === 'string') holidays.add(d)
      for (const d of year?.makeup ?? []) if (typeof d === 'string') makeups.add(d)
    }
    return { holidays, makeups }
  } catch {
    return { holidays: new Set(), makeups: new Set() }
  }
}

export function isWorkday(key, tables = { holidays: new Set(), makeups: new Set() }) {
  if (typeof key !== 'string' || !DAY_RE.test(key)) return false
  if (tables.makeups?.has(key)) return true
  if (tables.holidays?.has(key)) return false
  return isWeekdayByCalendar(key)
}
