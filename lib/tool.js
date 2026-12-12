/** dsh-teamlead 的 agent 工具：团队四象限 + 会议纪要待办导入 + 追溯摘要 + 提醒邮件。 */

import { TeamError, todayKey } from './store.js'
import { readMinutesTodos } from './import-minutes.js'
import { sendMail } from './mailer.js'
import { buildDigest, renderDigestText } from './digest.js'
import { ping, initTable, pullRecords, pushTasks, saveState } from './feishu.js'

const STATUS_LABEL = { todo: '待办', 'in-progress': '进行中', done: '已完成' }

function failure(error) {
  if (error instanceof TeamError) return { ok: false, error: { code: error.code, message: error.message } }
  return { ok: false, error: { code: 'ERROR', message: error instanceof Error ? error.message : String(error) } }
}

function describeTask(t) {
  const status = STATUS_LABEL[t.status] ?? t.status
  const due = t.dueDate ? ` · 截止${t.dueDate}` : ' · 未设截止'
  const flags = []
  if (t.status !== 'done' && t.dueDate && t.dueDate < todayKey()) flags.push('逾期')
  if (t.chaseCount > 0) flags.push(`已追${t.chaseCount}次`)
  const flagText = flags.length ? `【${flags.join('·')}】` : ''
  return `- (${t.id}) ${t.assignee}｜${t.title} ［${status}${due}］${flagText}`
}

export function createTeamTaskTool(store, ready) {
  const ACTIONS = ['list', 'add', 'update', 'complete', 'chase', 'delete']
  const NEEDS_ID = ['update', 'complete', 'chase', 'delete']

  async function run(input = {}) {
    await ready
    if (input === null || typeof input !== 'object' || Array.isArray(input)) {
      throw new TeamError('invalid-input', '参数必须是对象')
    }
    const action = input.action
    if (!ACTIONS.includes(action)) throw new TeamError('invalid-input', `不支持的 action：${String(action)}，可用 ${ACTIONS.join(' / ')}`)
    if (NEEDS_ID.includes(action) && (typeof input.id !== 'string' || !input.id.trim())) {
      throw new TeamError('invalid-input', 'id 必填')
    }
    if (action === 'list') return await store.list(input)
    if (action === 'add') {
      const { action: _a, ...fields } = input
      return { item: await store.add(fields) }
    }
    if (action === 'update') {
      const { action: _a, ...patch } = input
      return { item: await store.update(input.id, patch) }
    }
    if (action === 'complete') return { item: await store.complete(input.id, input.done !== false) }
    if (action === 'chase') return await store.chase(input.id)
    return { removed: await store.remove(input.id) }
  }

  return {
    name: 'teamlead_task',
    description:
      '管理「团队待办」——自己（owner=self）与他人（owner=other）的任务统一进入四象限，以对用户的重要和紧急程度分类，与 personal_todo 分离、可同步飞书。' +
      'action=list 查询（可按 owner=self/other、status=open/todo/in-progress/done、assignee、overdue=true、q 筛选）；' +
      'add 新建（owner 归属、title、assignee 负责人、quadrant 四象限、dueDate YYYY-MM-DD、notes、source 来源）；' +
      'update 修改；complete 完成/取消；chase 记录一次追溯（他人任务）；delete 删除。' +
      '只在用户明确要求记录、查询或追溯任务时调用。',
    parameters: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ACTIONS, description: '要执行的操作' },
        id: { type: 'string', description: '任务 id（除 list/add 外必填）' },
        owner: { type: 'string', enum: ['self', 'other'], description: '归属：self=自己；other=他人（默认 other），均可设置四象限' },
        title: { type: 'string', description: '任务标题（add/update）' },
        assignee: { type: 'string', description: '负责人姓名（add/update）' },
        requester: { type: 'string', description: '需求人，默认「我」' },
        dueDate: { type: 'string', description: '截止日期 YYYY-MM-DD，可空' },
        status: { type: 'string', enum: ['todo', 'in-progress', 'done'], description: '状态（update）' },
        quadrant: {
          type: 'string',
          enum: ['urgent_important', 'important_not_urgent', 'urgent_not_important', 'neither'],
          description: '四象限（选填；自己和他人任务均按对用户的重要/紧急程度填写，未填则保留未分类）',
        },
        notes: { type: 'string', description: '备注' },
        source: {
          type: 'object',
          description: '来源 { type: minutes|chat, day, ref }',
          properties: {
            type: { type: 'string' },
            day: { type: 'string' },
            ref: { type: 'string' },
          },
          additionalProperties: false,
        },
        done: { type: 'boolean', description: 'complete 传 false 表示取消完成' },
        overdue: { type: 'boolean', description: 'list 时只查已逾期且未完成' },
        q: { type: 'string', description: 'list 关键词（标题/负责人/备注）' },
      },
      required: ['action'],
      additionalProperties: false,
    },
    output: {
      schema: { type: 'object' },
      render(_args, value) {
        if (Array.isArray(value?.items)) {
          const s = value.summary ?? {}
          const head = `团队待办：进行中 ${s.open ?? 0} · 已逾期 ${s.overdue ?? 0}`
          const by = Object.entries(s.byAssignee ?? {}).map(([k, v]) => `${k}(${v})`).join(' ')
          const lines = value.items.map(describeTask)
          return [{ type: 'text', text: [head, by ? `按人：${by}` : '', ...lines].filter(Boolean).join('\n') }]
        }
        if (value?.item) return [{ type: 'text', text: `已保存 (${value.item.id})：${value.item.assignee}｜${value.item.title}` }]
        if (value?.chased) return [{ type: 'text', text: `已追溯 (${value.chased.id})：${value.chased.assignee}｜${value.chased.title}（第 ${value.chased.chaseCount} 次，${value.chased.lastChase}）` }]
        if (value?.removed) return [{ type: 'text', text: `已删除 (${value.removed.id})` }]
        return [{ type: 'text', text: JSON.stringify(value) }]
      },
    },
    execute: run,
  }
}

export function createImportMinutesTool(store, ready) {
  async function run(input = {}) {
    await ready
    const day = typeof input.day === 'string' && input.day.trim() ? input.day.trim() : undefined
    try {
      return await readMinutesTodos(day)
    } catch (error) {
      return failure(error)
    }
  }

  return {
    name: 'teamlead_import_minutes',
    description:
      '从本地「会议纪要」插件（dsh-meeting-memo）读取某天（缺省取最近有纪要的一天）已保存的纪要，' +
      '抽出「### TODO」小节里的待办，返回结构化清单（含来源场次 topic/sessionId），' +
      '供你归档到 teamlead_task：自己用 owner=self，别人用 owner=other 并填负责人；均按对用户的重要/紧急程度填写 quadrant。只读，不写入。',
    parameters: {
      type: 'object',
      properties: {
        day: { type: 'string', description: '日期 yyyy-MM-dd；缺省取最近有纪要的一天' },
      },
      additionalProperties: false,
    },
    output: {
      schema: { type: 'object' },
      render(_args, value) {
        if (value?.ok === false) return [{ type: 'text', text: value.error?.message ?? JSON.stringify(value) }]
        const lines = [`纪要 ${value.day}：共 ${value.totalTodos ?? 0} 条待办`]
        for (const s of value.sessions ?? []) {
          if (!s.todos.length) continue
          lines.push('')
          lines.push(`【${s.topic || s.id}】`)
          for (const t of s.todos) lines.push(`- ${t}`)
        }
        return [{ type: 'text', text: lines.join('\n') }]
      },
    },
    execute: run,
  }
}

export function createDigestTool(store, ready) {
  async function run() {
    await ready
    try {
      const digest = buildDigest(store.snapshot().tasks, todayKey())
      return { digest, text: renderDigestText(digest) }
    } catch (error) {
      return failure(error)
    }
  }

  return {
    name: 'teamlead_digest',
    description:
      '生成团队待办中他人任务的工作日追溯摘要：列出已逾期（今天该去追）、今日到期、未设截止的他人任务，并按负责人汇总。只读。',
    parameters: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
    output: {
      schema: { type: 'object' },
      render(_args, value) {
        return [{ type: 'text', text: value?.text ?? JSON.stringify(value) }]
      },
    },
    execute: run,
  }
}

export function createNotifyTool(store, ready, getSmtp) {
  async function run() {
    await ready
    try {
      const smtp = getSmtp()
      const digest = buildDigest(store.snapshot().tasks, todayKey())
      const text = renderDigestText(digest)
      await sendMail(smtp, { subject: `[团队待办] ${digest.date} 工作日提醒`, text })
      return { ok: true, sentTo: smtp.to, digest }
    } catch (error) {
      return { ok: false, error: { code: 'SEND_FAILED', message: error instanceof Error ? error.message : String(error) } }
    }
  }

  return {
    name: 'teamlead_notify',
    description:
      '立即发送一封「他人任务」追溯摘要邮件（用插件配置里的 SMTP）。可用于手动触发或测试邮件。',
    parameters: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
    output: {
      schema: { type: 'object' },
      render(_args, value) {
        if (value?.ok === true) return [{ type: 'text', text: `已发送到 ${value.sentTo}` }]
        return [{ type: 'text', text: value?.error?.message ?? JSON.stringify(value) }]
      },
    },
    execute: run,
  }
}

export function createSyncTool(store, feishuReady, feishu) {
  async function run(input = {}) {
    await feishuReady
    const op = input.op
    if (op === 'ping') return await ping({ config: feishu.config })
    if (op === 'init') {
      const next = await initTable({ config: feishu.config, state: feishu.state })
      feishu.state = next
      await saveState(feishu.file, next)
      return { ok: true, state: next }
    }
    if (op === 'pull') {
      const remote = await pullRecords({ config: feishu.config, state: feishu.state })
      const result = await store.mergeRemote(remote)
      return { ok: true, ...result, remote: remote.length }
    }
    if (op === 'push') {
      const result = await pushTasks({ config: feishu.config, state: feishu.state, tasks: store.snapshot().tasks })
      return { ok: true, ...result }
    }
    throw new TeamError('invalid-input', 'op 只能是 ping / init / pull / push')
  }

  return {
    name: 'teamlead_sync',
    description:
      '在本地与飞书多维表格（Base）之间同步团队待办。op=init 首次初始化飞书表格；' +
      'op=pull 从飞书拉取并覆盖本地缓存；op=push 把本地任务推到飞书；op=ping 检查 lark-cli 是否可用。' +
      '需要本机安装并登录 lark-cli。',
    parameters: {
      type: 'object',
      properties: {
        op: { type: 'string', enum: ['ping', 'init', 'pull', 'push'], description: '同步操作' },
      },
      required: ['op'],
      additionalProperties: false,
    },
    output: {
      schema: { type: 'object' },
      render(_args, value) {
        if (!value?.ok) return [{ type: 'text', text: value?.error?.message ?? JSON.stringify(value) }]
        if (value.state) return [{ type: 'text', text: `飞书表格已初始化：base_token=${value.state.baseToken} table_id=${value.state.tableId}` }]
        if (value.remote !== undefined) return [{ type: 'text', text: `从飞书拉取 ${value.remote} 条，本地共 ${value.count} 条` }]
        if (value.created !== undefined) return [{ type: 'text', text: `推送完成：新建 ${value.created} 条，更新 ${value.updated} 条` }]
        if (value.bin !== undefined) return [{ type: 'text', text: `lark-cli 可用：${value.bin}（${value.source}）` }]
        return [{ type: 'text', text: JSON.stringify(value) }]
      },
    },
    execute: run,
  }
}
