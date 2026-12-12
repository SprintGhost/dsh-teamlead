/** 把他人任务池组合成一份工作日追溯摘要。 */

export function buildDigest(tasks, date) {
  // 只对「他人任务池」做追溯摘要；自己的四象限任务由 personal_todo/侧栏负责
  const open = tasks.filter((t) => t.status !== 'done' && t.owner !== 'self')
  const overdueItems = open.filter((t) => t.dueDate && t.dueDate < date)
  const dueTodayItems = open.filter((t) => t.dueDate === date)
  const noDateItems = open.filter((t) => !t.dueDate)
  const byAssignee = {}
  for (const t of open) byAssignee[t.assignee] = (byAssignee[t.assignee] ?? 0) + 1
  return {
    date,
    open: open.length,
    overdue: overdueItems.length,
    dueToday: dueTodayItems.length,
    noDate: noDateItems.length,
    byAssignee,
    overdueItems,
    dueTodayItems,
    noDateItems,
  }
}

export function renderDigestText(digest) {
  const lines = []
  lines.push(`【团队待办 · 工作日提醒】${digest.date}`)
  lines.push('')
  lines.push(`他人任务：进行中 ${digest.open} · 已逾期 ${digest.overdue} · 今日到期 ${digest.dueToday} · 未设截止 ${digest.noDate}`)
  const by = Object.entries(digest.byAssignee ?? {})
  if (by.length) lines.push(`按人：${by.map(([k, v]) => `${k}(${v})`).join(' ')}`)
  if (digest.overdueItems.length) {
    lines.push('')
    lines.push('⚠️ 已逾期（今天该去追）：')
    for (const t of digest.overdueItems) {
      lines.push(`- ${t.assignee}｜${t.title}（截止 ${t.dueDate}${t.chaseCount ? `，已追 ${t.chaseCount} 次` : ''}）`)
    }
  }
  if (digest.dueTodayItems.length) {
    lines.push('')
    lines.push('📌 今日到期：')
    for (const t of digest.dueTodayItems) lines.push(`- ${t.assignee}｜${t.title}`)
  }
  if (digest.noDateItems.length) {
    lines.push('')
    lines.push('🗂 未设截止（建议补个日期）：')
    for (const t of digest.noDateItems) lines.push(`- ${t.assignee}｜${t.title}`)
  }
  return lines.join('\n')
}
