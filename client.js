window.__ModuleLoader__.load({
  id: 'dsh-teamlead',
  factory(require) {
    const React = require('react')
    const { useState, useEffect, useCallback, useRef } = React
    const h = React.createElement

    const NS = 'dsh-teamlead'

    const dict = {
      zh: {
        nav: '团队待办',
        title: '团队待办',
        empty: '暂无待办',
        selfEmpty: '暂无待办',
        refresh: '刷新',
        push: '同步到飞书',
        init: '初始化飞书表格',
        quadrant: '四象限',
        othersTitle: '他人任务池',
        addTitlePlaceholder: '待办内容',
        addAssigneePlaceholder: '负责人（他人任务必填）',
        addOwnerSelf: '我自己',
        addOwnerOther: '他人',
        adding: '新增',
        complete: '完成',
        reopen: '取消完成',
        chase: '追一下',
        remove: '删除',
        addTitleRequired: '请输入待办内容',
        addOwnerRequired: '请填写负责人',
        saved: '已保存',
        doneTag: '已完成',
        chaseTag: '已催',
        q_urgent_important: '重要且紧急',
        q_important_not_urgent: '重要不紧急',
        q_urgent_not_important: '紧急不重要',
        q_neither: '不重要不紧急',
        q_empty_urgent_important: '马上做',
        q_empty_important_not_urgent: '计划做',
        q_empty_urgent_not_important: '交给别人或自己做',
        q_empty_neither: '有空再做',
        unclassified: '未分类',
        refreshOk: '已刷新',
        syncOk: '已同步到飞书',
        initOk: '飞书表格已初始化',
        prevMonth: '上个月',
        nextMonth: '下个月',
        backToToday: '今天',
        statusAll: '全部',
        statusTodo: '待办',
        statusDone: '已完成',
        rangeAll: '全部',
        rangeDay: '当天',
        rangeMonth: '当月',
        rangeYear: '当年',
        weekdays: '一二三四五六日',
      },
      en: {
        nav: 'Team To-Do',
        title: 'Team To-Do',
        empty: 'No tasks',
        selfEmpty: 'No tasks',
        refresh: 'Refresh',
        push: 'Sync to Feishu',
        init: 'Init Feishu Table',
        quadrant: 'Quadrant',
        othersTitle: "Others' tasks",
        addTitlePlaceholder: 'Task title',
        addAssigneePlaceholder: 'Assignee (required for others)',
        addOwnerSelf: 'Mine',
        addOwnerOther: 'Other',
        adding: 'Add',
        complete: 'Complete',
        reopen: 'Mark undone',
        chase: 'Chase',
        remove: 'Remove',
        addTitleRequired: 'Title is required',
        addOwnerRequired: 'Assignee is required',
        saved: 'Saved',
        doneTag: 'Done',
        chaseTag: 'Chased',
        q_urgent_important: 'Urgent & Important',
        q_important_not_urgent: 'Important, Not Urgent',
        q_urgent_not_important: 'Urgent, Not Important',
        q_neither: 'Neither',
        q_empty_urgent_important: 'Do now',
        q_empty_important_not_urgent: 'Plan',
        q_empty_urgent_not_important: 'Delegate',
        q_empty_neither: 'Later',
        unclassified: 'Unclassified',
        refreshOk: 'Refreshed',
        syncOk: 'Synced to Feishu',
        initOk: 'Feishu table initialized',
        prevMonth: 'Prev',
        nextMonth: 'Next',
        backToToday: 'Today',
        statusAll: 'All',
        statusTodo: 'To-do',
        statusDone: 'Done',
        rangeAll: 'All',
        rangeDay: 'Day',
        rangeMonth: 'Month',
        rangeYear: 'Year',
        weekdays: 'MTWTFSS',
      },
    }

    function apiUrl(method) {
      return new URL('teamlead/api/' + method, document.baseURI).href
    }

    async function fetchApi(method, payload) {
      const res = await fetch(apiUrl(method), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload || {}),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok || (body && body.ok === false)) {
        const em = body && body.error ? (body.error.message || body.error) : (body && body.message)
        throw new Error(em || ('HTTP ' + res.status))
      }
      return body && typeof body === 'object' ? body.result : body
    }

    function todayStr() {
      const d = new Date()
      const p = (n) => String(n).padStart(2, '0')
      return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate())
    }

    function dateKeyOf(d) {
      const p = (n) => String(n).padStart(2, '0')
      return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate())
    }

    // Monday-first 6-week grid (42 cells) for the mini calendar
    function monthGrid(year, month) {
      const first = new Date(year, month, 1)
      const offset = (first.getDay() + 6) % 7
      const start = new Date(year, month, 1 - offset)
      const cells = []
      for (let i = 0; i < 42; i += 1) {
        cells.push(dateKeyOf(new Date(start.getFullYear(), start.getMonth(), start.getDate() + i)))
      }
      return cells
    }

    function monthTitle(year, month) {
      return `${year}年${month + 1}月`
    }

    // 2x2 grid order matching the reference screenshot
    const Q_ORDER = ['urgent_not_important', 'urgent_important', 'neither', 'important_not_urgent']
    const Q_COLOR = {
      urgent_not_important: '#e0a800',
      urgent_important: '#e5484d',
      neither: '#6f9e5b',
      important_not_urgent: '#8b7cf6',
    }

    const S = {
      root: {
        padding: '12px', display: 'flex', flexDirection: 'column', gap: '10px',
        fontSize: '13px', lineHeight: 1.5, color: 'inherit',
      },
      head: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' },
      title: { margin: 0, fontSize: '15px', fontWeight: 600 },
      summary: { color: 'rgba(128,128,128,0.95)', fontSize: '12px' },
      btns: { display: 'flex', gap: '6px', flexWrap: 'wrap' },
      btn: {
        cursor: 'pointer', border: '1px solid rgba(128,128,128,0.4)', background: 'transparent',
        color: 'inherit', borderRadius: '6px', padding: '3px 8px', fontSize: '12px', whiteSpace: 'nowrap',
      },
      form: { display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' },
      input: {
        border: '1px solid rgba(128,128,128,0.35)', background: 'transparent', color: 'inherit',
        borderRadius: '6px', padding: '4px 8px', fontSize: '12px', minWidth: 0,
      },
      grid: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' },
      card: {
        border: '1px solid rgba(128,128,128,0.18)', borderRadius: '8px', overflow: 'hidden',
        minHeight: '130px', display: 'flex', flexDirection: 'column',
        background: 'rgba(255,255,255,0.015)',
      },
      cardHead: {
        display: 'flex', alignItems: 'center', gap: '4px', padding: '7px 6px 6px 9px',
        borderBottom: '1px solid rgba(128,128,128,0.12)',
      },
      cardName: {
        fontWeight: 600, fontSize: '12px', flex: 1, minWidth: 0,
        whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
      },
      cardCount: { color: 'rgba(128,128,128,0.9)', fontSize: '12px', marginRight: '2px' },
      plusBtn: {
        cursor: 'pointer', border: 'none', background: 'transparent',
        color: 'rgba(128,128,128,0.9)', fontSize: '17px', lineHeight: 1, padding: '0 3px',
      },
      cardBody: { flex: 1, display: 'flex', flexDirection: 'column', padding: '2px 0' },
      empty: {
        flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center',
        justifyContent: 'center', gap: '4px', color: 'rgba(128,128,128,0.75)',
        fontSize: '11.5px', padding: '18px 8px', textAlign: 'center',
      },
      row: {
        display: 'flex', alignItems: 'center', gap: '6px', padding: '5px 9px',
        borderBottom: '1px solid rgba(128,128,128,0.07)',
      },
      rowTitle: {
        flex: 1, minWidth: 0, fontSize: '12px', whiteSpace: 'nowrap',
        overflow: 'hidden', textOverflow: 'ellipsis',
      },
      rowDue: { color: 'rgba(128,128,128,0.95)', fontSize: '11px', whiteSpace: 'nowrap', flex: 'none' },
      overdue: { color: '#e5484d' },
      check: {
        width: '14px', height: '14px', borderRadius: '50%', flex: 'none',
        border: '1.5px solid rgba(128,128,128,0.55)', background: 'transparent',
        padding: 0, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
        color: '#fff', fontSize: '9px', lineHeight: 1,
      },
      checkDone: { background: '#6f9e5b', borderColor: '#6f9e5b' },
      miniBtn: {
        cursor: 'pointer', border: 'none', background: 'transparent',
        color: 'rgba(128,128,128,0.85)', fontSize: '11px', lineHeight: 1, padding: '0 2px', flex: 'none',
      },
      doneTitle: { textDecoration: 'line-through', color: 'rgba(128,128,128,0.8)' },
      subhead: { fontSize: '13px', fontWeight: 600, margin: '10px 0 4px' },
      error: { color: '#e5484d', fontSize: '12px' },
      hint: { color: 'rgba(128,128,128,0.95)', fontSize: '11px' },
      miniCalendar: { padding: '6px 6px 4px', border: '1px solid rgba(128,128,128,0.18)', borderRadius: '8px' },
      calendarHead: { display: 'flex', alignItems: 'center', gap: 2, height: 26, marginBottom: 2 },
      calendarBtn: {
        cursor: 'pointer', border: 'none', background: 'transparent', color: 'inherit',
        width: 24, height: 24, borderRadius: 4, fontSize: 18, lineHeight: 1, padding: 0,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      },
      calendarTitle: { flex: 1, textAlign: 'center', fontSize: 12, fontWeight: 600 },
      calendarGrid: { display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 1 },
      calendarWeekday: { fontSize: 10, lineHeight: 18, textAlign: 'center', color: 'rgba(128,128,128,0.9)' },
      calendarCell: {
        height: 25, display: 'flex', flexDirection: 'column', alignItems: 'center',
        justifyContent: 'center', border: 'none', background: 'transparent', cursor: 'pointer',
        borderRadius: 4, fontSize: 11, color: 'inherit', position: 'relative', padding: 0,
      },
      calendarCellToday: {
        fontWeight: 600, color: 'var(--dsw-alias-state-business-primary)',
        textDecoration: 'underline', textDecorationThickness: '1px', textUnderlineOffset: '2px',
      },
      calendarCellSelected: { background: 'var(--dsw-alias-interactive-bg-hover)' },
      calendarDot: { width: 4, height: 4, borderRadius: '50%', display: 'block', marginTop: 2 },
      btnGhost: { cursor: 'pointer', border: 'none', background: 'transparent', color: 'var(--dsw-alias-state-business-primary)', fontSize: 11, padding: '0 6px', height: 20 },
      segBlock: { display: 'flex', flexDirection: 'column', gap: 4 },
      segRow: { display: 'flex', gap: 4 },
      segBtn: {
        flex: 1, cursor: 'pointer', border: '1px solid rgba(128,128,128,0.25)',
        background: 'transparent', color: 'inherit', borderRadius: '6px', height: 26,
        fontSize: '11.5px', padding: '0 2px', whiteSpace: 'nowrap',
      },
      segBtnActive: {
        borderColor: 'var(--dsw-alias-state-business-primary)',
        color: 'var(--dsw-alias-state-business-primary)', fontWeight: 600,
        background: 'rgba(91,124,250,0.08)',
      },
    }

    function EmptyIcon() {
      return h('svg', {
        viewBox: '0 0 32 32', width: 30, height: 30, 'aria-hidden': true,
        style: { opacity: 0.55, display: 'block' },
      },
        h('rect', { x: 10, y: 8, width: 12, height: 16, rx: 2, fill: 'none', stroke: 'currentColor', strokeWidth: 1.4 }),
        h('path', { d: 'M13 8V6.5A1.5 1.5 0 0 1 14.5 5h3A1.5 1.5 0 0 1 19 6.5V8', fill: 'none', stroke: 'currentColor', strokeWidth: 1.4 }),
        h('path', { d: 'M13.6 16l1.8 1.8L18.6 14', fill: 'none', stroke: 'currentColor', strokeWidth: 1.3, strokeLinecap: 'round', strokeLinejoin: 'round' }),
      )
    }

    function TaskRow(props) {
      const { t, it, act } = props
      const done = it.status === 'done'
      const overdue = !done && it.dueDate && it.dueDate < todayStr()
      const dueText = it.dueDate ? it.dueDate.slice(5) : ''
      return h('div', { style: S.row },
        h('button', {
          type: 'button',
          style: { ...S.check, ...(done ? S.checkDone : {}) },
          onClick: () => act('complete', { id: it.id, done: !done }),
          title: done ? t('reopen') : t('complete'),
          'aria-label': done ? t('reopen') : t('complete'),
        }, done ? '✓' : ''),
        h('div', { style: { ...S.rowTitle, ...(done ? S.doneTitle : {}) }, title: it.title },
          (it.owner === 'other' ? (it.assignee || '') + '｜' : '') + it.title),
        dueText ? h('div', { style: { ...S.rowDue, ...(overdue ? S.overdue : {}) } }, dueText) : null,
        it.owner === 'other' && !done
          ? h('button', { type: 'button', style: S.miniBtn, onClick: () => act('chase', { id: it.id }), title: t('chase') }, t('chase').slice(0, 1))
          : null,
        h('button', { type: 'button', style: S.miniBtn, onClick: () => act('remove', { id: it.id }), title: t('remove'), 'aria-label': t('remove') }, '×'),
      )
    }

    function TeamPage(props) {
      const { t } = props
      const [state, setState] = useState({ loading: true, error: '', items: [], summary: {} })
      const [title, setTitle] = useState('')
      const [assignee, setAssignee] = useState('')
      const [due, setDue] = useState('')
      const [owner, setOwner] = useState('self')
      const [quadrant, setQuadrant] = useState('urgent_important')
      const [msg, setMsg] = useState('')
      const titleRef = useRef(null)
      const _now = new Date()
      const [monthCursor, setMonthCursor] = useState({ year: _now.getFullYear(), month: _now.getMonth() })
      const [selectedDay, setSelectedDay] = useState('')
      const [statusFilter, setStatusFilter] = useState('all')
      const [rangeMode, setRangeMode] = useState('all')

      const refresh = useCallback(async () => {
        setState((s) => ({ ...s, loading: true, error: '' }))
        try {
          const r = await fetchApi('list', {})
          setState({ loading: false, error: '', items: r.items || [], summary: r.summary || {} })
        } catch (e) {
          setState({ loading: false, error: String(e.message || e), items: [], summary: {} })
        }
      }, [])

      useEffect(() => { refresh() }, [refresh])

      const act = useCallback(async (method, payload) => {
        try {
          await fetchApi(method, payload)
          await refresh()
        } catch (e) {
          setState((s) => ({ ...s, error: String(e.message || e) }))
        }
      }, [refresh])

      const runSync = useCallback(async (method, okKey) => {
        setState((s) => ({ ...s, error: '' }))
        try {
          await fetchApi(method, {})
          setMsg(t(okKey))
          await refresh()
        } catch (e) {
          setState((s) => ({ ...s, error: String(e.message || e) }))
        }
      }, [refresh, t])

      const quickAdd = useCallback((q) => {
        setOwner('self')
        setQuadrant(q)
        setTitle('')
        setAssignee('')
        setDue('')
        setMsg('')
        setTimeout(() => { titleRef.current && titleRef.current.focus() }, 0)
      }, [])

      const submitAdd = useCallback(async () => {
        const tt = title.trim()
        if (!tt) { setMsg(t('addTitleRequired')); return }
        const payload = { title: tt, owner, quadrant: owner === 'self' ? quadrant : null }
        if (owner === 'other') {
          payload.assignee = assignee.trim()
          if (!payload.assignee) { setMsg(t('addOwnerRequired')); return }
        }
        if (due.trim()) payload.dueDate = due.trim()
        try {
          await fetchApi('add', payload)
          setTitle(''); setAssignee(''); setDue(''); setMsg(t('saved'))
          await refresh()
        } catch (e) {
          setState((s) => ({ ...s, error: String(e.message || e) }))
        }
      }, [title, owner, quadrant, assignee, due, refresh, t])

      const onEnter = (fn) => (e) => { if (e.key === 'Enter') { e.preventDefault(); fn() } }

      const items = state.items || []
      const monthKey = `${monthCursor.year}-${String(monthCursor.month + 1).padStart(2, '0')}`
      const today = todayStr()
      const dayTarget = selectedDay || today

      const visibleItems = items.filter((it) => {
        if (statusFilter === 'done' && it.status !== 'done') return false
        if (statusFilter === 'todo' && it.status === 'done') return false
        if (rangeMode === 'all') return true
        const d = it.dueDate
        if (!d) return false
        if (rangeMode === 'day') return d === dayTarget
        if (rangeMode === 'month') return d.slice(0, 7) === monthKey
        if (rangeMode === 'year') return d.slice(0, 4) === String(monthCursor.year)
        return true
      })

      const selfItems = visibleItems.filter((it) => (it.owner || 'self') === 'self')
      const otherItems = visibleItems.filter((it) => it.owner === 'other')

      const byQ = {}
      for (const q of Q_ORDER) byQ[q] = []
      const unclassified = []
      for (const it of selfItems) {
        const q = it.quadrant && Q_ORDER.includes(it.quadrant) ? it.quadrant : null
        if (q) byQ[q].push(it); else unclassified.push(it)
      }

      const othersByAssignee = {}
      for (const it of otherItems) {
        const k = it.assignee || '—'
        ;(othersByAssignee[k] = othersByAssignee[k] || []).push(it)
      }

      const cards = Q_ORDER.map((q) => {
        const list = byQ[q]
        return h('div', { key: q, style: S.card },
          h('div', { style: { ...S.cardHead, borderLeft: '3px solid ' + Q_COLOR[q] } },
            h('div', { style: { ...S.cardName, color: Q_COLOR[q] } }, t('q_' + q)),
            h('div', { style: S.cardCount }, String(list.length)),
            h('button', {
              type: 'button', style: S.plusBtn, onClick: () => quickAdd(q),
              title: t('addTitlePlaceholder'), 'aria-label': t('addTitlePlaceholder'),
            }, '+'),
          ),
          h('div', { style: S.cardBody },
            list.length === 0
              ? h('div', { style: S.empty }, h(EmptyIcon), h('div', null, t('q_empty_' + q)))
              : list.map((it) => h(TaskRow, { key: it.id, t, it, act })),
          ),
        )
      })

      const moveMonth = (delta) => {
        const at = new Date(monthCursor.year, monthCursor.month + delta, 1)
        setMonthCursor({ year: at.getFullYear(), month: at.getMonth() })
      }
      const pickDay = (key) => { setSelectedDay(key); setRangeMode('day') }
      const backToday = () => {
        const at = new Date()
        setMonthCursor({ year: at.getFullYear(), month: at.getMonth() })
        setSelectedDay(todayStr())
        setRangeMode('day')
      }

      const dueColor = {}
      for (const it of items) {
        if (it.dueDate && !dueColor[it.dueDate]) {
          dueColor[it.dueDate] = it.quadrant && Q_COLOR[it.quadrant] ? Q_COLOR[it.quadrant] : 'rgba(128,128,128,0.7)'
        }
      }
      const cells = monthGrid(monthCursor.year, monthCursor.month)
      const wd = t('weekdays').split('')

      const calendarEl = h('div', { style: S.miniCalendar },
        h('div', { style: S.calendarHead },
          h('button', { type: 'button', style: S.calendarBtn, 'aria-label': t('prevMonth'), onClick: () => moveMonth(-1) }, '‹'),
          h('div', { style: S.calendarTitle }, monthTitle(monthCursor.year, monthCursor.month)),
          h('button', { type: 'button', style: S.calendarBtn, 'aria-label': t('nextMonth'), onClick: () => moveMonth(1) }, '›'),
        ),
        h('div', { style: { display: 'flex', justifyContent: 'flex-end', marginBottom: 2 } },
          h('button', { type: 'button', style: S.btnGhost, onClick: backToday }, t('backToToday'))),
        h('div', { style: S.calendarGrid, 'aria-hidden': 'true' },
          wd.map((label, i) => h('div', { key: 'w' + i, style: S.calendarWeekday }, label))),
        h('div', { style: S.calendarGrid },
          cells.map((key) => {
            const inMonth = key.slice(0, 7) === monthKey
            const isToday = key === today
            const isSelected = key === selectedDay
            const dot = dueColor[key]
            return h('button', {
              key, type: 'button', 'aria-label': key,
              style: {
                ...S.calendarCell,
                ...(isToday ? S.calendarCellToday : null),
                ...(isSelected ? S.calendarCellSelected : null),
                ...(inMonth ? null : { opacity: 0.35 }),
              },
              onClick: () => pickDay(key),
            },
              String(Number(key.slice(8, 10))),
              dot ? h('span', { style: { ...S.calendarDot, background: dot }, 'aria-hidden': 'true' }) : null,
            )
          }),
        ),
      )

      const seg = (value, label, current, onChange) =>
        h('button', {
          key: value, type: 'button',
          style: { ...S.segBtn, ...(current === value ? S.segBtnActive : null) },
          'aria-pressed': current === value ? 'true' : 'false',
          onClick: () => onChange(value),
        }, label)

      const filterEl = h('div', { style: S.segBlock },
        h('div', { style: S.segRow },
          [['all', t('statusAll')], ['todo', t('statusTodo')], ['done', t('statusDone')]].map(([v, l]) => seg(v, l, statusFilter, setStatusFilter))),
        h('div', { style: S.segRow },
          [['all', t('rangeAll')], ['day', t('rangeDay')], ['month', t('rangeMonth')], ['year', t('rangeYear')]].map(([v, l]) => seg(v, l, rangeMode, setRangeMode))),
      )

      return h('div', { style: S.root },
        h('div', { style: S.head },
          h('h3', { style: S.title }, t('title')),
          h('div', { style: S.btns },
            h('button', { type: 'button', style: S.btn, onClick: () => runSync('list', 'refreshOk') }, t('refresh')),
            h('button', { type: 'button', style: S.btn, onClick: () => runSync('sync_push', 'syncOk') }, t('push')),
            h('button', { type: 'button', style: S.btn, onClick: () => runSync('feishu_init', 'initOk') }, t('init')),
          ),
        ),
        calendarEl,
        filterEl,
        h('div', { style: S.form },
          h('input', {
            ref: titleRef, style: { ...S.input, flex: '1 1 150px' },
            placeholder: t('addTitlePlaceholder'), value: title,
            onChange: (e) => setTitle(e.target.value), onKeyDown: onEnter(submitAdd),
          }),
          h('input', {
            style: { ...S.input, flex: '0 1 90px' }, placeholder: t('addAssigneePlaceholder'),
            value: assignee, onChange: (e) => setAssignee(e.target.value), onKeyDown: onEnter(submitAdd),
          }),
          h('input', {
            style: { ...S.input, flex: '0 1 110px' }, placeholder: 'YYYY-MM-DD',
            value: due, onChange: (e) => setDue(e.target.value), onKeyDown: onEnter(submitAdd),
          }),
          h('select', { style: { ...S.input, flex: '0 1 90px' }, value: owner, onChange: (e) => setOwner(e.target.value) },
            h('option', { value: 'self' }, t('addOwnerSelf')),
            h('option', { value: 'other' }, t('addOwnerOther'))),
          owner === 'self' ? h('select', { style: { ...S.input, flex: '0 1 110px' }, value: quadrant, onChange: (e) => setQuadrant(e.target.value) },
            h('option', { value: 'urgent_important' }, t('q_urgent_important')),
            h('option', { value: 'important_not_urgent' }, t('q_important_not_urgent')),
            h('option', { value: 'urgent_not_important' }, t('q_urgent_not_important')),
            h('option', { value: 'neither' }, t('q_neither'))) : null,
          h('button', { type: 'button', style: S.btn, onClick: submitAdd, disabled: !title.trim() }, t('adding')),
        ),
        state.error ? h('div', { style: S.error }, state.error) : null,
        msg ? h('div', { style: S.hint }, msg) : null,
        h('div', { style: S.grid }, cards),
        unclassified.length
          ? h('div', null,
              h('div', { style: S.subhead }, t('unclassified')),
              h('div', { style: S.card },
                h('div', { style: { ...S.cardHead, borderLeft: '3px solid rgba(128,128,128,0.4)' } },
                  h('div', { style: { ...S.cardName, color: 'rgba(128,128,128,0.9)' } }, t('unclassified')),
                  h('div', { style: S.cardCount }, String(unclassified.length))),
                h('div', { style: S.cardBody }, unclassified.map((it) => h(TaskRow, { key: it.id, t, it, act }))),
              ))
          : null,
        otherItems.length
          ? h('div', null,
              h('div', { style: S.subhead }, t('othersTitle')),
              Object.entries(othersByAssignee).map(([name, list]) =>
                h('div', { key: name, style: S.card },
                  h('div', { style: { ...S.cardHead, borderLeft: '3px solid rgba(128,128,128,0.4)' } },
                    h('div', { style: { ...S.cardName, color: 'rgba(200,200,200,0.95)' } }, name),
                    h('div', { style: S.cardCount }, String(list.length))),
                  h('div', { style: S.cardBody }, list.map((it) => h(TaskRow, { key: it.id, t, it, act }))),
                )),
            )
          : null,
        state.loading && items.length === 0 ? h('div', { style: S.summary }, '…') : null,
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
