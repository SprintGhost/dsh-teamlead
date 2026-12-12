/** dsh-teamlead 客户端半身：侧栏「团队待办」面板。 */
window.__ModuleLoader__.load({
  id: 'dsh-teamlead',
  factory(require) {
    const React = require('react')
    const { useState, useEffect, useCallback } = React
    const h = React.createElement

    const NS = 'dsh-teamlead'
    const dict = {
      zh: {
        nav: '团队待办',
        title: '他人任务',
        empty: '还没有他人任务。可在对话里说「帮我把 XX 记成张三的待办」。',
        refresh: '刷新',
        assignee: '负责人',
        due: '截止',
        add: '新增',
        addTitlePlaceholder: '任务标题',
        addAssigneePlaceholder: '负责人',
        complete: '完成',
        chase: '追溯',
        remove: '删除',
        overdue: '逾期',
        chased: '已追',
        noDue: '未设截止',
        open: '进行中',
        status_todo: '待办',
        status_in_progress: '进行中',
        status_done: '已完成',
        error: '操作失败',
      },
      en: {
        nav: 'Team tasks',
        title: 'Other people’s tasks',
        empty: 'No tasks yet. Ask the agent to record one.',
        refresh: 'Refresh',
        assignee: 'Owner',
        due: 'Due',
        add: 'Add',
        addTitlePlaceholder: 'Task title',
        addAssigneePlaceholder: 'Owner',
        complete: 'Done',
        chase: 'Chase',
        remove: 'Remove',
        overdue: 'Overdue',
        chased: 'Chased',
        noDue: 'No due date',
        open: 'Open',
        status_todo: 'To do',
        status_in_progress: 'In progress',
        status_done: 'Done',
        error: 'Operation failed',
      },
    }

    function apiUrl(method) {
      return new URL(`teamlead/api/${method}`, document.baseURI).href
    }

    async function fetchApi(method, payload) {
      const res = await fetch(apiUrl(method), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload ?? {}),
      })
      const body = await res.json().catch(() => null)
      if (!body) throw new Error('bad response')
      if (!body.ok) throw new Error(body.error?.message ?? 'request failed')
      return body.result
    }

    function todayStr() {
      const d = new Date()
      const m = String(d.getMonth() + 1).padStart(2, '0')
      const day = String(d.getDate()).padStart(2, '0')
      return `${d.getFullYear()}-${m}-${day}`
    }

    const S = {
      root: { padding: '16px', fontSize: '13px', lineHeight: 1.5, color: 'inherit' },
      head: { display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: '12px', gap: '8px' },
      title: { margin: 0, fontSize: '16px', fontWeight: 600 },
      summary: { color: 'rgba(128,128,128,0.95)', fontSize: '12px', marginTop: '2px' },
      btn: { cursor: 'pointer', border: '1px solid rgba(128,128,128,0.4)', background: 'transparent', color: 'inherit', borderRadius: '6px', padding: '3px 8px', fontSize: '12px', whiteSpace: 'nowrap' },
      btnPrimary: { cursor: 'pointer', border: '1px solid #3b82f6', background: '#3b82f6', color: '#fff', borderRadius: '6px', padding: '4px 10px', fontSize: '12px', whiteSpace: 'nowrap' },
      row: { display: 'flex', alignItems: 'center', gap: '8px', padding: '8px 0', borderBottom: '1px solid rgba(128,128,128,0.18)' },
      rowMain: { flex: 1, minWidth: 0 },
      rowTitle: { fontWeight: 500 },
      rowMeta: { color: 'rgba(128,128,128,0.95)', fontSize: '12px' },
      badge: { fontSize: '11px', padding: '1px 6px', borderRadius: '4px', whiteSpace: 'nowrap' },
      overdueBadge: { color: '#ef4444', background: 'rgba(239,68,68,0.14)' },
      doneRow: { opacity: 0.55 },
      form: { display: 'flex', gap: '6px', marginBottom: '12px', flexWrap: 'wrap' },
      input: { border: '1px solid rgba(128,128,128,0.4)', background: 'transparent', color: 'inherit', borderRadius: '6px', padding: '4px 8px', fontSize: '12px', minWidth: 0 },
      error: { color: '#ef4444', fontSize: '12px', margin: '8px 0' },
    }

    function TeamPage(props) {
      const t = props.t
      const [state, setState] = useState({ loading: true, error: null, items: [], summary: {} })
      const [title, setTitle] = useState('')
      const [assignee, setAssignee] = useState('')
      const [due, setDue] = useState('')

      const refresh = useCallback(() => {
        setState((s) => ({ ...s, loading: true, error: null }))
        fetchApi('list', {})
          .then((r) => setState({ loading: false, error: null, items: r.items ?? [], summary: r.summary ?? {} }))
          .catch((e) => setState({ loading: false, error: e?.message ?? t('error'), items: [], summary: {} }))
      }, [t])

      useEffect(() => { refresh() }, [refresh])

      const act = (method, payload) => {
        fetchApi(method, payload)
          .then(refresh)
          .catch((e) => setState((s) => ({ ...s, error: e?.message ?? t('error') })))
      }

      const submitAdd = () => {
        if (!title.trim()) return
        act('add', {
          title: title.trim(),
          assignee: assignee.trim() || undefined,
          dueDate: due.trim() || undefined,
        })
        setTitle('')
        setAssignee('')
        setDue('')
      }

      const onEnter = (fn) => (e) => { if (e.key === 'Enter') fn() }

      const rows = state.items.map((it) => {
        const done = it.status === 'done'
        const overdue = !done && it.dueDate && it.dueDate < todayStr()
        const meta = [it.dueDate || t('noDue'), t(`status_${it.status}`) || it.status, it.chaseCount > 0 ? `${t('chased')}×${it.chaseCount}` : null]
          .filter(Boolean).join(' · ')
        return h('div', { key: it.id, style: { ...S.row, ...(done ? S.doneRow : {}) } },
          h('div', { style: S.rowMain },
            h('div', { style: S.rowTitle }, `${it.assignee}｜${it.title}`),
            h('div', { style: S.rowMeta }, meta)),
          overdue ? h('span', { style: { ...S.badge, ...S.overdueBadge } }, t('overdue')) : null,
          !done ? h('button', { style: S.btn, onClick: () => act('chase', { id: it.id }) }, t('chase')) : null,
          !done ? h('button', { style: S.btn, onClick: () => act('complete', { id: it.id }) }, t('complete')) : null,
          h('button', { style: S.btn, onClick: () => act('remove', { id: it.id }) }, t('remove')),
        )
      })

      return h('div', { style: S.root },
        h('div', { style: S.head },
          h('div', null,
            h('div', { style: S.title }, t('title')),
            h('div', { style: S.summary }, `${t('open')} ${state.summary.open ?? 0} · ${t('overdue')} ${state.summary.overdue ?? 0}`)),
          h('button', { style: S.btnPrimary, onClick: refresh }, t('refresh'))),
        h('div', { style: S.form },
          h('input', { style: { ...S.input, flex: '1 1 140px' }, placeholder: t('addTitlePlaceholder'), value: title, onChange: (e) => setTitle(e.target.value), onKeyDown: onEnter(submitAdd) }),
          h('input', { style: { ...S.input, flex: '0 1 90px' }, placeholder: t('addAssigneePlaceholder'), value: assignee, onChange: (e) => setAssignee(e.target.value), onKeyDown: onEnter(submitAdd) }),
          h('input', { style: { ...S.input, flex: '0 1 110px' }, placeholder: 'YYYY-MM-DD', value: due, onChange: (e) => setDue(e.target.value), onKeyDown: onEnter(submitAdd) }),
          h('button', { style: S.btnPrimary, onClick: submitAdd, disabled: !title.trim() }, t('add'))),
        state.error ? h('div', { style: S.error }, state.error) : null,
        state.loading && state.items.length === 0 ? h('div', { style: S.summary }, '…') : null,
        rows.length ? rows : (!state.loading ? h('div', { style: S.summary }, t('empty')) : null),
      )
    }

    function TeamIcon(props) {
      const size = props?.size ?? 16
      return h('svg', { viewBox: '0 0 36 36', width: size, height: size, 'aria-hidden': true },
        h('rect', { x: 5, y: 10, width: 11, height: 17, rx: 2.5, fill: '#5B7CFA' }),
        h('rect', { x: 8.5, y: 7, width: 4, height: 3, rx: 1, fill: '#5B7CFA' }),
        h('path', { d: 'M8 16l1.6 1.6L12.5 15', fill: 'none', stroke: '#fff', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round' }),
        h('path', { d: 'M8 21l1.6 1.6L12.5 20', fill: 'none', stroke: '#fff', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round' }),
        h('circle', { cx: 27.5, cy: 12.5, r: 3.3, fill: '#3FB68B' }),
        h('rect', { x: 23.7, y: 18.5, width: 7.6, height: 9, rx: 3.7, fill: '#3FB68B' }),
      )
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        const locale = ctx.get('locale')
        let t = (key) => dict.zh[key] ?? key
        if (locale) {
          ctx.effect(() => locale.register(NS, dict), 'dsh-teamlead: dictionaries')
          t = locale.bind(NS)
        }

        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist', id: 'teamlead', order: 30,
          label: () => t('nav'), locale: NS, inject: () => ({ t }),
        }, (props) => h(TeamIcon, props)))

        ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main', key: 'teamlead', locale: NS, inject: () => ({ t }),
        }, (props) => h(TeamPage, props)))
      },
    }
  },
})
