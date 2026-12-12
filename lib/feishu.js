/** 飞书多维表格（Base）同步：初始化建表 / 拉取 / 推送。全部经 lark-cli 调用。 */

import { readFile, mkdir, writeFile, mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { TeamError } from './store.js'
import { resolveLarkBin, runLark, parseJsonOutput } from './lark.js'

const FIELD_NAME = {
  title: '标题',
  owner: '归属',
  assignee: '负责人',
  quadrant: '四象限',
  dueDate: '截止日期',
  status: '状态',
  notes: '备注',
  source: '来源',
  chaseCount: '追溯次数',
  localId: '本地id',
}

const FIELDS = [
  { name: '标题', type: 'text' },
  { name: '归属', type: 'text' },
  { name: '负责人', type: 'text' },
  { name: '四象限', type: 'text' },
  { name: '截止日期', type: 'text' },
  { name: '状态', type: 'text' },
  { name: '备注', type: 'text' },
  { name: '来源', type: 'text' },
  { name: '追溯次数', type: 'number' },
  { name: '本地id', type: 'text' },
]

const QUADRANT_LABEL = {
  urgent_important: '重要且紧急',
  important_not_urgent: '重要不紧急',
  urgent_not_important: '紧急不重要',
  neither: '不重要不紧急',
}
const QUADRANT_BY_LABEL = Object.fromEntries(Object.entries(QUADRANT_LABEL).map(([k, v]) => [v, k]))

function requireFeishu(state) {
  if (!state || !state.baseToken || !state.tableId) {
    throw new TeamError('invalid-input', '飞书表格还没初始化：请先点「初始化飞书表格」，或手动配置 baseToken/tableId')
  }
  return state
}

function buildFieldsJson() {
  return JSON.stringify(FIELDS)
}

function taskToFields(task) {
  const source = task.source
  return {
    [FIELD_NAME.title]: task.title || '',
    [FIELD_NAME.owner]: task.owner === 'self' ? '自己' : '他人',
    [FIELD_NAME.assignee]: task.assignee || '',
    [FIELD_NAME.quadrant]: task.quadrant ? QUADRANT_LABEL[task.quadrant] || '' : '',
    [FIELD_NAME.dueDate]: task.dueDate || '',
    [FIELD_NAME.status]: task.status || 'todo',
    [FIELD_NAME.notes]: task.notes || '',
    [FIELD_NAME.source]: source ? `${source.type || 'chat'}:${source.day || ''}` : '',
    [FIELD_NAME.chaseCount]: task.chaseCount || 0,
    [FIELD_NAME.localId]: task.id || '',
  }
}

function recordToTask(row) {
  const fields = row?.fields && typeof row.fields === 'object' ? row.fields : row
  const get = (k) => fields?.[k]
  const text = (v) => (Array.isArray(v) ? v.join('') : typeof v === 'object' && v ? JSON.stringify(v) : String(v ?? '').trim())
  const owner = text(get(FIELD_NAME.owner)) === '自己' ? 'self' : 'other'
  const sourceText = text(get(FIELD_NAME.source))
  const [stype, sday] = sourceText.includes(':') ? sourceText.split(/:(.*)/s) : ['chat', '']
  return {
    id: text(get(FIELD_NAME.localId)) || `tt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
    title: text(get(FIELD_NAME.title)) || '未命名',
    owner,
    assignee: text(get(FIELD_NAME.assignee)) || (owner === 'self' ? '我' : '未指定'),
    quadrant: QUADRANT_BY_LABEL[text(get(FIELD_NAME.quadrant))] || null,
    dueDate: text(get(FIELD_NAME.dueDate)),
    status: text(get(FIELD_NAME.status)) || 'todo',
    notes: text(get(FIELD_NAME.notes)),
    source: sday || stype ? { type: stype || 'chat', day: sday || '', ref: '' } : null,
    chaseCount: Number(get(FIELD_NAME.chaseCount)) || 0,
    feishuRecordId: String(row?.record_id || row?.recordId || ''),
  }
}

function extractTokens(obj) {
  const flat = obj && typeof obj === 'object' ? obj : {}
  const data = flat.data && typeof flat.data === 'object' ? flat.data : flat
  const baseToken = data.base_token ?? data.baseToken ?? data.app_token ?? data.appToken ?? ''
  const tableId = data.table_id ?? data.tableId ?? ''
  return { baseToken: String(baseToken || ''), tableId: String(tableId || '') }
}

export async function initTable({ config, state = {} }) {
  const bin = resolveLarkBin(config)
  const fields = buildFieldsJson()
  const result = await runLark(bin.bin, [
    'base', '+base-create',
    '--name', 'TeamLead 任务',
    '--table-name', 'TODO',
    '--fields', fields,
    '--as', 'user',
  ], { timeoutMs: 180000 })
  if (result.code !== 0 || result.spawnError) {
    throw new TeamError('io-error', `lark-cli 执行失败：${result.spawnError || result.stderr || result.stdout}`)
  }
  const obj = parseJsonOutput(result)
  const tokens = extractTokens(obj)
  if (!tokens.baseToken || !tokens.tableId) {
    throw new TeamError('io-error', `建表成功但没解析到 base_token/table_id，原始输出：${result.stdout.slice(0, 500)}`)
  }
  return { ...state, baseToken: tokens.baseToken, tableId: tokens.tableId, createdAt: new Date().toISOString() }
}

export async function pullRecords({ config, state }) {
  const st = requireFeishu(state)
  const bin = resolveLarkBin(config)
  const dir = await mkdtemp(join(tmpdir(), 'teamlead-feishu-'))
  const outFile = join(dir, 'records.ndjson')
  const result = await runLark(bin.bin, [
    'base', '+record-list',
    '--base-token', st.baseToken,
    '--table-id', st.tableId,
    '--format', 'ndjson',
    '--output', outFile,
    '--as', 'user',
  ], { timeoutMs: 180000 })
  if (result.code !== 0 || result.spawnError) {
    throw new TeamError('io-error', `lark-cli 拉取失败：${result.spawnError || result.stderr || result.stdout}`)
  }
  const text = await readFile(outFile, 'utf8').catch(() => '')
  const rows = text.split(/\r?\n/).filter((l) => l.trim()).map((l) => { try { return JSON.parse(l) } catch { return null } }).filter(Boolean)
  return rows.map(recordToTask)
}

export async function pushTasks({ config, state, tasks }) {
  const st = requireFeishu(state)
  const bin = resolveLarkBin(config)
  const creates = tasks.filter((t) => !t.feishuRecordId)
  const updates = tasks.filter((t) => t.feishuRecordId)

  if (creates.length) {
    const result = await runLark(bin.bin, [
      'base', '+record-batch-create',
      '--base-token', st.baseToken,
      '--table-id', st.tableId,
      '--json', JSON.stringify({ create_records: creates.map(taskToFields) }),
      '--as', 'user',
    ], { timeoutMs: 180000 })
    if (result.code !== 0 || result.spawnError) {
      throw new TeamError('io-error', `lark-cli 新建记录失败：${result.spawnError || result.stderr || result.stdout}`)
    }
  }

  if (updates.length) {
    const updateRecords = {}
    for (const t of updates) updateRecords[t.feishuRecordId] = taskToFields(t)
    const result = await runLark(bin.bin, [
      'base', '+record-batch-update',
      '--base-token', st.baseToken,
      '--table-id', st.tableId,
      '--json', JSON.stringify({ update_records: updateRecords }),
      '--as', 'user',
    ], { timeoutMs: 180000 })
    if (result.code !== 0 || result.spawnError) {
      throw new TeamError('io-error', `lark-cli 更新记录失败：${result.spawnError || result.stderr || result.stdout}`)
    }
  }

  return { created: creates.length, updated: updates.length }
}

export async function ping({ config }) {
  const bin = resolveLarkBin(config)
  const result = await runLark(bin.bin, ['base', '--help'], { timeoutMs: 30000 })
  if (result.code !== 0 || result.spawnError) {
    return { ok: false, bin: bin.bin, source: bin.source, error: result.spawnError || result.stderr || 'lark-cli not available' }
  }
  return { ok: true, bin: bin.bin, source: bin.source }
}

export async function loadState(file) {
  try {
    const raw = await readFile(file, 'utf8')
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

export async function saveState(file, state) {
  await mkdir(dirname(file), { recursive: true })
  await writeFile(file, JSON.stringify(state, null, 2), 'utf8')
  return state
}

export { taskToFields, recordToTask, FIELDS }
