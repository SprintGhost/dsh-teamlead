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
        dueDate: '截止日期',
        dueDateOptional: '截止日期（可选）',
        dateFilter: '按截止日期筛选',
        dateHelp: '选日期只筛选当天到期的任务，不会改期。逾期未完成的任务保留原截止日期；查看它们请选日期范围“全部”及状态“待办”。',
        overdue: '已逾期',
        moveQuadrant: '调整象限',
        filters: '日历与筛选',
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
        dueDate: 'Due date',
        dueDateOptional: 'Due date (optional)',
        dateFilter: 'Filter by due date',
        dateHelp: 'Selecting a date only shows tasks due that day; it does not reschedule them. Overdue tasks keep their original due dates. Choose the All date range and To-do status to see them.',
        overdue: 'Overdue',
        moveQuadrant: 'Change quadrant',
        filters: 'Calendar & filters',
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

    const CSS = `
      .teamlead-page { container-type: inline-size; }
      .teamlead-page *, .teamlead-page *::before, .teamlead-page *::after { box-sizing: border-box; }
      .teamlead-layout { display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; flex: 1; }
      .teamlead-filters { min-width: 0; }
      .teamlead-filters > summary { cursor: pointer; padding: 4px 0 8px; }
      .teamlead-filter-content { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; }
      .teamlead-board { min-width: 0; display: flex; flex-direction: column; gap: 12px; }
      .teamlead-quadrants { grid-template-columns: minmax(0, 1fr); }
      .teamlead-quadrants > section { min-height: 220px; }
      .teamlead-page input, .teamlead-page select { max-width: 100%; }
      .teamlead-page select { color-scheme: light dark; }
      .teamlead-page option { background-color: Canvas; color: CanvasText; }
      @container (min-width: 520px) {
        .teamlead-quadrants { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        .teamlead-filter-content { grid-template-columns: 240px minmax(0, 1fr); align-items: start; }
      }
      @container (min-width: 820px) {
        .teamlead-layout { grid-template-columns: 246px minmax(0, 1fr); }
        .teamlead-filters { border-right: 1px solid rgba(128,128,128,0.18); padding-right: 14px; }
        .teamlead-filter-content { grid-template-columns: minmax(0, 1fr); }
        .teamlead-quadrants { flex: 1; grid-template-rows: repeat(2, minmax(260px, 1fr)); }
      }
    `

    const S = {
      root: {
        padding: '12px', display: 'flex', flexDirection: 'column', gap: '10px',
        fontSize: '13px', lineHeight: 1.5, color: 'inherit',
        width: '100%', height: '100%', minWidth: 0, minHeight: 0, overflow: 'auto', boxSizing: 'border-box',
      },
      head: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '8px' },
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
      grid: { display: 'grid', gap: '12px' },
      card: {
        border: '1px solid rgba(128,128,128,0.25)', borderRadius: '10px', overflow: 'hidden', minWidth: 0,
        minHeight: '130px', display: 'flex', flexDirection: 'column',
        background: 'rgba(128,128,128,0.06)',
      },
      cardHead: {
        display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 12px',
        borderBottom: '1px solid rgba(128,128,128,0.12)',
      },
      cardName: {
        fontWeight: 600, fontSize: '12px', flex: 1, minWidth: 0,
        overflowWrap: 'anywhere',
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
        fontSize: '11.5px', padding: '30px 8px', textAlign: 'center',
      },
      row: {
        display: 'flex', alignItems: 'flex-start', gap: '8px', padding: '10px 12px',
        borderBottom: '1px solid rgba(128,128,128,0.07)',
      },
      rowTitle: {
        minWidth: 0, fontSize: '12px', overflowWrap: 'anywhere',
      },
      rowContent: { flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '6px' },
      rowMeta: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px', minWidth: 0 },
      ownerTag: {
        fontSize: '11px', border: '1px solid rgba(128,128,128,0.35)',
        borderRadius: '4px', padding: '0 5px', overflowWrap: 'anywhere',
      },
      rowDue: { color: 'rgba(128,128,128,0.95)', fontSize: '11px', whiteSpace: 'nowrap', flex: 'none' },
      overdue: { color: '#e5484d' },
      check: {
        width: '14px', height: '14px', borderRadius: '50%', flex: 'none',
        border: '1.5px solid rgba(128,128,128,0.55)', background: 'transparent',
        padding: 0, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
        color: '#fff', fontSize: '9px', lineHeight: 1, marginTop: '3px',
      },
      checkDone: { background: '#6f9e5b', borderColor: '#6f9e5b' },
      miniBtn: {
        cursor: 'pointer', border: 'none', background: 'transparent',
        color: 'inherit', fontSize: '11px', lineHeight: 1.5, padding: '2px 4px', flex: 'none',
      },
      doneTitle: { textDecoration: 'line-through', color: 'rgba(128,128,128,0.8)' },
      subhead: { fontSize: '13px', fontWeight: 600, margin: '10px 0 4px' },
      error: { color: '#e5484d', fontSize: '12px' },
      hint: { color: 'rgba(128,128,128,0.95)', fontSize: '11px' },
      miniCalendar: { padding: '6px 6px 4px', minWidth: 0 },
      calendarHead: { display: 'flex', alignItems: 'center', gap: 2, height: 26, marginBottom: 2 },
      calendarBtn: {
        cursor: 'pointer', border: 'none', background: 'transparent', color: 'inherit',
        width: 24, height: 24, borderRadius: 4, fontSize: 18, lineHeight: 1, padding: 0,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      },
      calendarTitle: { flex: 1, textAlign: 'center', fontSize: 12, fontWeight: 600 },
      calendarGrid: { display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 1 },
      calendarWeekday: { fontSize: 10, lineHeight: '18px', textAlign: 'center', color: 'rgba(128,128,128,0.9)' },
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
        viewBox: '0 0 32 32', width: 48, height: 48, 'aria-hidden': true,
        style: { opacity: 0.55, display: 'block' },
      },
        h('rect', { x: 10, y: 8, width: 12, height: 16, rx: 2, fill: 'none', stroke: 'currentColor', strokeWidth: 1.4 }),
        h('path', { d: 'M13 8V6.5A1.5 1.5 0 0 1 14.5 5h3A1.5 1.5 0 0 1 19 6.5V8', fill: 'none', stroke: 'currentColor', strokeWidth: 1.4 }),
        h('path', { d: 'M13.5 13.5l5 5m0-5l-5 5', fill: 'none', stroke: 'currentColor', strokeWidth: 1.3, strokeLinecap: 'round' }),
      )
    }

    function TaskRow(props) {
      const { t, it, act } = props
      const done = it.status === 'done'
      const overdue = !done && it.dueDate && it.dueDate < todayStr()
      return h('div', { style: S.row, 'data-task-id': it.id },
        h('button', {
          type: 'button',
          style: { ...S.check, ...(done ? S.checkDone : {}) },
          onClick: () => act('complete', { id: it.id, done: !done }),
          title: done ? t('reopen') : t('complete'),
          'aria-label': done ? t('reopen') : t('complete'),
        }, done ? '✓' : ''),
        h('div', { style: S.rowContent },
          h('div', { style: { ...S.rowTitle, ...(done ? S.doneTitle : {}) } }, it.title),
          h('div', { style: S.rowMeta },
            h('span', { style: S.ownerTag }, it.owner === 'other'
              ? `${t('addOwnerOther')} · ${it.assignee || '—'}`
              : t('addOwnerSelf')),
            it.dueDate ? h('span', {
              style: { ...S.rowDue, ...(overdue ? S.overdue : {}) },
              title: `${t('dueDate')}: ${it.dueDate}`,
            }, it.dueDate, overdue ? ` · ${t('overdue')}` : '') : null,
            it.chaseCount > 0 ? h('span', { style: S.hint }, `${t('chaseTag')} ${it.chaseCount}`) : null,
            it.owner === 'other' && !done
              ? h('button', { type: 'button', style: S.miniBtn, onClick: () => act('chase', { id: it.id }) }, t('chase'))
              : null,
            h('select', {
              style: { ...S.input, padding: '1px 3px', fontSize: '11px', minWidth: 0 },
              value: Q_ORDER.includes(it.quadrant) ? it.quadrant : '',
              'aria-label': `${t('moveQuadrant')}: ${it.title}`,
              onChange: (e) => act('update', { id: it.id, quadrant: e.target.value || null }),
            },
              h('option', { value: '' }, t('unclassified')),
              Q_ORDER.map((q) => h('option', { key: q, value: q }, t('q_' + q)))),
          ),
        ),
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
        const payload = { title: tt, owner, quadrant }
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

      const byQ = {}
      for (const q of Q_ORDER) byQ[q] = []
      const unclassified = []
      for (const it of visibleItems) {
        const q = it.quadrant && Q_ORDER.includes(it.quadrant) ? it.quadrant : null
        if (q) byQ[q].push(it); else unclassified.push(it)
      }

      const cards = Q_ORDER.map((q) => {
        const list = byQ[q]
        return h('section', { key: q, style: S.card, 'aria-label': t('q_' + q), 'data-quadrant': q },
          h('div', { style: S.cardHead },
            h('span', { style: { width: '3px', height: '16px', borderRadius: '2px', background: Q_COLOR[q], flex: 'none' }, 'aria-hidden': true }),
            h('div', { style: S.cardName }, t('q_' + q)),
            h('div', { style: S.cardCount }, String(list.length)),
            h('button', {
              type: 'button', style: S.plusBtn, onClick: () => quickAdd(q),
              title: t('addTitlePlaceholder'), 'aria-label': `${t('adding')}: ${t('q_' + q)}`,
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
        h('div', { style: S.hint }, t('dateFilter'),
          rangeMode === 'day' ? ` · ${dayTarget}` : ''),
        h('div', { style: S.segRow },
          [['all', t('rangeAll')], ['day', t('rangeDay')], ['month', t('rangeMonth')], ['year', t('rangeYear')]].map(([v, l]) => seg(v, l, rangeMode, setRangeMode))),
        h('div', { style: S.hint }, t('dateHelp')),
      )

      return h('div', { style: S.root, className: 'teamlead-page' },
        h('style', null, CSS),
        h('div', { style: S.head },
          h('h3', { style: S.title }, t('title')),
          h('div', { style: S.btns },
            h('button', { type: 'button', style: S.btn, onClick: () => runSync('list', 'refreshOk') }, t('refresh')),
            h('button', { type: 'button', style: S.btn, onClick: () => runSync('sync_push', 'syncOk') }, t('push')),
            h('button', { type: 'button', style: S.btn, onClick: () => runSync('feishu_init', 'initOk') }, t('init')),
          ),
        ),
        h('div', { style: S.form },
          h('input', {
            ref: titleRef, style: { ...S.input, flex: '1 1 150px' },
            placeholder: t('addTitlePlaceholder'), 'aria-label': t('addTitlePlaceholder'), value: title,
            onChange: (e) => setTitle(e.target.value), onKeyDown: onEnter(submitAdd),
          }),
          owner === 'other' ? h('input', {
            style: { ...S.input, flex: '0 1 90px' }, placeholder: t('addAssigneePlaceholder'),
            'aria-label': t('addAssigneePlaceholder'),
            value: assignee, onChange: (e) => setAssignee(e.target.value), onKeyDown: onEnter(submitAdd),
          }) : null,
          h('label', { style: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px', minWidth: 0 } },
            h('span', { style: S.hint }, t('dueDateOptional')),
            h('input', {
              style: { ...S.input, flex: '0 1 130px' }, type: 'date', 'aria-label': t('dueDate'),
              value: due, onChange: (e) => setDue(e.target.value), onKeyDown: onEnter(submitAdd),
            }),
          ),
          h('select', { style: { ...S.input, flex: '0 1 90px' }, 'aria-label': t('addOwnerSelf') + ' / ' + t('addOwnerOther'), value: owner, onChange: (e) => setOwner(e.target.value) },
            h('option', { value: 'self' }, t('addOwnerSelf')),
            h('option', { value: 'other' }, t('addOwnerOther'))),
          h('select', { style: { ...S.input, flex: '0 1 130px' }, 'aria-label': t('quadrant'), value: quadrant, onChange: (e) => setQuadrant(e.target.value) },
            h('option', { value: 'urgent_important' }, t('q_urgent_important')),
            h('option', { value: 'important_not_urgent' }, t('q_important_not_urgent')),
            h('option', { value: 'urgent_not_important' }, t('q_urgent_not_important')),
            h('option', { value: 'neither' }, t('q_neither'))),
          h('button', { type: 'button', style: S.btn, onClick: submitAdd, disabled: !title.trim() }, t('adding')),
        ),
        state.error ? h('div', { style: S.error, role: 'alert' }, state.error) : null,
        msg ? h('div', { style: S.hint, role: 'status' }, msg) : null,
        h('div', { className: 'teamlead-layout' },
          h('details', { className: 'teamlead-filters', open: true },
            h('summary', null, t('filters')),
            h('div', { className: 'teamlead-filter-content' }, calendarEl, filterEl)),
          h('div', { className: 'teamlead-board' },
            h('div', { style: S.grid, className: 'teamlead-quadrants' }, cards),
            unclassified.length
              ? h('section', { style: S.card, 'aria-label': t('unclassified') },
                  h('div', { style: S.cardHead },
                    h('div', { style: S.cardName }, t('unclassified')),
                    h('div', { style: S.cardCount }, String(unclassified.length))),
                  h('div', { style: S.cardBody }, unclassified.map((it) => h(TaskRow, { key: it.id, t, it, act }))),
                )
              : null,
          ),
        ),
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
