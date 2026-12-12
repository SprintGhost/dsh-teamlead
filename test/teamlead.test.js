import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import test from 'node:test'
import vm from 'node:vm'
import { createStore } from '../lib/store.js'
import { apply } from '../index.js'

const source = await readFile(new URL('../client.js', import.meta.url), 'utf8')
const quadrants = ['urgent_not_important', 'urgent_important', 'neither', 'important_not_urgent']

function client(items) {
  const state = []
  const calls = []
  let cursor = 0
  let component
  let translate
  let plugin
  const React = {
    createElement(type, props, ...children) {
      return typeof type === 'function'
        ? type(props)
        : { type, props: props || {}, children: children.flat(Infinity).filter((v) => v != null && v !== false) }
    },
    useState(initial) {
      const index = cursor++
      if (!(index in state)) state[index] = index === 0 ? { items, loading: false, summary: {} } : initial
      return [state[index], (next) => { state[index] = typeof next === 'function' ? next(state[index]) : next }]
    },
    useEffect() {},
    useCallback(fn) { return fn },
    useRef() { return { current: null } },
  }
  vm.runInNewContext(source, {
    window: { __ModuleLoader__: { load: (entry) => { plugin = entry.factory(() => React) } } },
    document: { baseURI: 'http://localhost/' },
    URL,
    setTimeout: (fn) => fn(),
    fetch: async (url, options) => {
      const method = new URL(url).pathname.split('/').at(-1)
      calls.push({ method, payload: JSON.parse(options.body) })
      return { ok: true, json: async () => ({ result: method === 'list' ? { items } : {} }) }
    },
  })
  plugin.apply({
    get: () => null,
    slots: {
      inject: (_name, fn) => fn(),
      register(options, render) {
        if (options.name === 'main') {
          component = render
          translate = options.inject().t
        }
      },
    },
  })
  return {
    calls,
    render() { cursor = 0; return component({ t: translate }) },
  }
}

function findAll(node, predicate) {
  if (typeof node !== 'object') return []
  return [...(predicate(node) ? [node] : []), ...node.children.flatMap((child) => findAll(child, predicate))]
}

const byLabel = (tree, label) => findAll(tree, (n) => n.props['aria-label'] === label)[0]
const text = (node) => typeof node === 'object' ? node.children.map(text).join('') : String(node)
const taskIds = (node) => findAll(node, (n) => n.props['data-task-id']).map((n) => n.props['data-task-id'])

test('both owners appear once in their quadrant; legacy unclassified tasks remain accessible', () => {
  const items = quadrants.flatMap((quadrant, i) => ['self', 'other'].map((owner) => ({
    id: `${owner}-${i}`, owner, quadrant, title: `${owner} ${i}`, status: 'todo', assignee: 'Alex', chaseCount: 2,
  })))
  items.push({ id: 'legacy', owner: 'other', quadrant: null, title: 'Legacy task', status: 'todo', assignee: 'Sam' })
  const tree = client(items).render()
  for (const [i, quadrant] of quadrants.entries()) {
    const card = findAll(tree, (n) => n.props['data-quadrant'] === quadrant)[0]
    assert.deepEqual(taskIds(card), [`self-${i}`, `other-${i}`])
    assert.match(text(card), /他人 · Alex/)
    assert.match(text(card), /已催 2/)
  }
  assert.deepEqual(taskIds(byLabel(tree, '未分类')), ['legacy'])
  assert.equal(taskIds(tree).length, items.length)
  assert.doesNotMatch(text(tree), /他人任务池/)
})

test('adding another owner retains the chosen quadrant, including quadrant quick-add', async () => {
  const page = client([])
  byLabel(page.render(), '我自己 / 他人').props.onChange({ target: { value: 'other' } })
  byLabel(page.render(), '新增: 重要且紧急').props.onClick()
  let tree = page.render()
  assert.equal(byLabel(tree, '我自己 / 他人').props.value, 'other')
  byLabel(tree, '待办内容').props.onChange({ target: { value: 'Follow up release' } })
  byLabel(tree, '负责人（他人任务必填）').props.onChange({ target: { value: 'Alex' } })
  tree = page.render()
  await findAll(tree, (n) => n.type === 'button' && text(n) === '新增')[0].props.onClick()
  assert.deepEqual(page.calls.find((c) => c.method === 'add').payload, {
    title: 'Follow up release', owner: 'other', quadrant: 'urgent_important', assignee: 'Alex',
  })
})

test('unclassified other tasks can be moved; chase and completion remain available in a quadrant', async () => {
  const page = client([
    { id: 'old', owner: 'other', title: 'Legacy', quadrant: null, status: 'todo', assignee: 'Sam' },
    { id: 'new', owner: 'other', title: 'Tracked', quadrant: 'urgent_important', status: 'todo', assignee: 'Alex' },
  ])
  const tree = page.render()
  await byLabel(tree, '调整象限: Legacy').props.onChange({ target: { value: 'urgent_important' } })
  const tracked = findAll(tree, (n) => n.props['data-task-id'] === 'new')[0]
  await findAll(tracked, (n) => n.type === 'button' && text(n) === '追一下')[0].props.onClick()
  await byLabel(tracked, '完成').props.onClick()
  assert.deepEqual(page.calls.filter((c) => c.method !== 'list'), [
    { method: 'update', payload: { id: 'old', quadrant: 'urgent_important' } },
    { method: 'chase', payload: { id: 'new' } },
    { method: 'complete', payload: { id: 'new', done: true } },
  ])
})

test('status and calendar filters apply equally to self and other tasks', () => {
  const now = new Date()
  const dueDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  const page = client([
    { id: 'self', owner: 'self', title: 'Self', quadrant: 'neither', status: 'todo', dueDate },
    { id: 'other', owner: 'other', title: 'Other', quadrant: 'neither', status: 'todo', dueDate },
    { id: 'done', owner: 'other', title: 'Done', quadrant: 'neither', status: 'done', dueDate },
    { id: 'undated', owner: 'other', title: 'Undated', quadrant: null, status: 'todo' },
  ])
  let tree = page.render()
  findAll(tree, (n) => n.type === 'button' && text(n) === '待办')[0].props.onClick()
  assert.deepEqual(taskIds(page.render()).sort(), ['other', 'self', 'undated'])
  tree = page.render()
  byLabel(tree, dueDate).props.onClick()
  assert.deepEqual(taskIds(page.render()).sort(), ['other', 'self'])
})

test('due-date selection only filters; overdue tasks remain dated and visible in All / To-do', () => {
  const now = new Date()
  const dateKey = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
  const today = dateKey(now)
  const yesterday = dateKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1))
  const tomorrow = dateKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1))
  const items = [
    { id: 'overdue', title: 'Overdue', status: 'todo', dueDate: yesterday },
    { id: 'today', title: 'Today', status: 'todo', dueDate: today },
    { id: 'future', title: 'Future', status: 'todo', dueDate: tomorrow },
    { id: 'done', title: 'Done', status: 'done', dueDate: yesterday },
    { id: 'undated', title: 'Undated', status: 'todo', dueDate: '' },
  ].map((item) => ({ ...item, owner: 'other', quadrant: 'urgent_important', assignee: 'Alex' }))
  const before = structuredClone(items)
  const page = client(items)
  const tree = page.render()
  const row = (id) => findAll(tree, (n) => n.props['data-task-id'] === id)[0]
  assert.match(text(row('overdue')), new RegExp(`${yesterday} · 已逾期`))
  for (const id of ['today', 'future', 'done', 'undated']) assert.doesNotMatch(text(row(id)), /已逾期/)
  byLabel(tree, today).props.onClick()
  assert.deepEqual(taskIds(page.render()), ['today'])
  assert.match(text(page.render()), new RegExp(`按截止日期筛选 · ${today}`))
  findAll(page.render(), (n) => n.type === 'button' && text(n) === '全部')[1].props.onClick()
  findAll(page.render(), (n) => n.type === 'button' && text(n) === '待办')[0].props.onClick()
  assert.deepEqual(taskIds(page.render()), ['overdue', 'today', 'future', 'undated'])
  assert.deepEqual(items, before)
  assert.deepEqual(page.calls, [])
})

test('quadrant summary combines owners and classification persists without changing task identity', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'teamlead-test-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const file = join(dir, 'tasks.json')
  const store = createStore({ file })
  await store.load()
  await store.add({ title: 'Mine', owner: 'self', quadrant: 'urgent_important' })
  const other = await store.add({ title: 'Follow up', owner: 'other', assignee: 'Alex', quadrant: 'urgent_important' })
  const legacy = await store.add({ title: 'Legacy', owner: 'other', assignee: 'Sam' })
  await store.chase(other.id)
  await store.update(legacy.id, { quadrant: 'important_not_urgent' })
  assert.deepEqual((await store.list()).summary.byQuadrant, { urgent_important: 2, important_not_urgent: 1 })
  await store.complete(other.id)
  assert.deepEqual((await store.list()).summary.byQuadrant, { urgent_important: 1, important_not_urgent: 1 })
  await store.close()
  const reloaded = createStore({ file })
  await reloaded.load()
  const saved = (await reloaded.list()).items.find((it) => it.id === legacy.id)
  assert.equal(saved.owner, 'other')
  assert.equal(saved.assignee, 'Sam')
  assert.equal(saved.quadrant, 'important_not_urgent')
  assert.equal((await reloaded.list()).items.find((it) => it.id === other.id).chaseCount, 1)
  await reloaded.close()
})

test('sidebar update API persists classification and reports missing tasks', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'teamlead-api-test-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  let handler
  const cleanups = []
  apply({
    effect(fn) { const cleanup = fn(); if (typeof cleanup === 'function') cleanups.push(cleanup) },
    webServer: { register(route) { handler = route.handler } },
    connection: { requestRejection: () => undefined },
    tools: { register() {} },
  }, { dataPath: join(dir, 'tasks.json'), feishuPath: join(dir, 'feishu.json') })
  t.after(() => cleanups.forEach((fn) => fn()))
  async function request(method, body) {
    const req = Readable.from([Buffer.from(JSON.stringify(body))])
    req.method = 'POST'
    req.url = '/teamlead/api/' + method
    let status
    let result
    await handler(req, {
      writeHead(code) { status = code },
      end(value) { result = JSON.parse(value) },
    })
    return { status, body: result }
  }
  const added = await request('add', { title: 'Follow up', owner: 'other', assignee: 'Alex' })
  const id = added.body.result.id
  const updated = await request('update', { id, quadrant: 'urgent_important' })
  assert.equal(updated.status, 200)
  assert.equal(updated.body.result.owner, 'other')
  assert.equal(updated.body.result.quadrant, 'urgent_important')
  const listed = await request('list', {})
  assert.equal(listed.body.result.items[0].quadrant, 'urgent_important')
  const missing = await request('update', { id: 'missing', quadrant: 'neither' })
  assert.equal(missing.status, 404)
  assert.equal(missing.body.ok, false)
})
