// ─── TasksList ────────────────────────────────────────────────────────────────

import { useState } from 'react'
import { EmptyState } from '../common/EmptyState.jsx'
import { isOverdue, overdueDuration, todayKey } from '../../utils/date.js'
import { taskDoneOnDate, taskDueOnDate } from '../../utils/roadmap.js'

export function TasksList({
  tasks,
  classes,
  urgentTasks,
  onAdd,
  onEdit,
  onDelete,
  onToggle,
  picks = [],
  pickStreak = 0,
  onTogglePick,
}) {
  const [search, setSearch] = useState('')
  const [tierF, setTierF] = useState('all')
  const [statF, setStatF] = useState('all')
  const [showCompleted, setShowCompleted] = useState(false)

  const now = new Date()
  const today = todayKey()
  const isDone = (task) => taskDoneOnDate(task, today)
  const filtered = [...tasks]
    .sort((a, b) => (isDone(a) !== isDone(b) ? (isDone(a) ? 1 : -1)
      : picks.includes(a.id) !== picks.includes(b.id) ? (picks.includes(a.id) ? -1 : 1)
      : new Date(a.due) - new Date(b.due)))
    .filter((t) => {
      const done = isDone(t)
      const ov = isOverdue(taskDueOnDate(t, today), done, now)
      return (
        t.name.toLowerCase().includes(search.toLowerCase()) &&
        (tierF === 'all' || String(t.tier) === tierF) &&
        (statF === 'all' ||
          (statF === 'done' && done) ||
          (statF === 'open' && !done && !ov) ||
          (statF === 'overdue' && ov))
      )
    })

  const pending = filtered.filter((t) => !isDone(t))
  const completed = filtered.filter((t) => isDone(t))
  const hiddenCompleted = Math.max(0, 5 - pending.length)
  const tasksToShow = showCompleted ? filtered : [...pending, ...completed.slice(0, hiddenCompleted)]

  const picksDone = picks.filter((id) => tasks.some((t) => t.id === id && isDone(t))).length
  const selectCls = 'bg-zinc-950 border border-zinc-800 text-zinc-400 rounded px-1.5 py-1 text-[11px] outline-none cursor-pointer'

  return (
    <div className="border-t-2 border-zinc-800">
      <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-800 bg-zinc-900/60">
        <h2 className="font-sans text-[11px] tracking-[0.2em] text-zinc-400 font-bold m-0">TASKS</h2>
        <button
          onClick={onAdd}
          aria-label="Add new task"
          className="w-[30px] h-[30px] rounded-md border-none cursor-pointer bg-accent hover:bg-zinc-200 text-zinc-950 font-sans text-lg font-bold leading-[28px] p-0 transition-colors duration-150"
        >
          +
        </button>
      </div>

      <div className="px-4 py-2.5 border-b border-zinc-900 bg-zinc-900/60 font-sans text-[11px] font-bold tracking-wide">
        {picks.length ? (
          <p className={picksDone === picks.length ? 'text-emerald-400' : 'text-zinc-300'}>
            ★ TODAY'S {picks.length}: {picksDone}/{picks.length} DONE{pickStreak > 0 ? ` · 🔥 ${pickStreak}-DAY STREAK` : ''}
          </p>
        ) : pending.length > 0 ? (
          <p className="text-zinc-400">★ Star up to 3 tasks that must get done today.</p>
        ) : null}
      </div>

      <div className="px-3 py-2.5 flex gap-1.5 border-b border-zinc-900 bg-zinc-900/60">
        <label htmlFor="task-search" className="sr-only">Search tasks</label>
        <input
          id="task-search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search…"
          className="flex-1 bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-xs text-zinc-200 outline-none focus:border-accent focus:ring-1 focus:ring-accent transition-colors font-sans"
        />
        <select value={tierF} onChange={(e) => setTierF(e.target.value)} aria-label="Filter by priority" className={selectCls}>
          <option value="all">All</option><option value="1">Low</option><option value="2">Med</option><option value="3">High</option>
        </select>
        <select value={statF} onChange={(e) => setStatF(e.target.value)} aria-label="Filter by status" className={selectCls}>
          <option value="all">All</option><option value="open">Open</option><option value="done">Done</option><option value="overdue">Late</option>
        </select>
      </div>

      <div className="bg-zinc-950/40">
        {tasksToShow.length === 0 ? (
          tasks.length === 0 ? (
            <EmptyState
              icon="📋"
              title="Add your first task"
              description="Tasks are one-off things with a due date — assignments, appointments, errands. Set a priority and get reminded."
              shortcut="Ctrl+T"
              ctaLabel="+ ADD YOUR FIRST TASK"
              onCta={onAdd}
            />
          ) : (
            <p className="font-sans text-[11px] text-zinc-500 p-4 text-center leading-relaxed">
              No tasks match your search
            </p>
          )
        ) : (
          tasksToShow.map((t) => {
            const effectiveDue = taskDueOnDate(t, today)
            const due = new Date(effectiveDue)
            const done = isDone(t)
            const ov = isOverdue(effectiveDue, done, now)
            const tierCol = [null, '#79a887', '#c0a35e', '#c27676'][t.tier]
            const subtasksDone = (t.subtasks || []).filter((s) => s.done).length
            const subtasksTotal = (t.subtasks || []).length
            const isUrgent = urgentTasks.some((ut) => ut.id === t.id)
            const hoursDiff = Math.max(0, Math.floor((due - now) / (1000 * 60 * 60)))
            const hoursText = ov ? overdueDuration(effectiveDue, now) : hoursDiff < 24 ? `${hoursDiff}h left` : ''
            const linkedClass = t.classId ? classes.find((c) => c.id === t.classId) : null

            return (
              <div key={t.id} className={`flex items-center gap-2.5 px-4 py-2.5 border-b border-zinc-900 relative ${done ? 'opacity-45' : ''}`}>
                {isUrgent && !done && (
                  <div className="urgent-blink absolute left-1 top-1/2 -translate-y-1/2 w-2 h-2 rounded-full bg-red-500" aria-hidden="true" />
                )}
                <button
                  onClick={() => onToggle(t.id)}
                  aria-label={done ? `Mark ${t.name} as not done` : `Mark ${t.name} as done`}
                  aria-pressed={done}
                  style={{ marginLeft: isUrgent && !done ? 12 : 0 }}
                  className={`tap-target w-[18px] h-[18px] rounded flex-shrink-0 transition-all duration-150 border-2 cursor-pointer ${
                    done ? 'border-zinc-400 bg-white' : 'border-zinc-600 bg-transparent'
                  }`}
                >
                  {done && <span className="text-[11px] text-zinc-950 block text-center leading-[18px] font-bold">✓</span>}
                </button>
                <div className="flex-1 min-w-0 cursor-pointer" onClick={() => onEdit(t.id)}>
                  <p className={`font-sans text-sm truncate font-semibold ${done ? 'text-zinc-500 line-through' : 'text-white'}`}>
                    {t.name}
                  </p>
                  <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                    <p className={`font-sans text-xs font-medium ${ov ? 'text-[#e0a0a0]' : isUrgent ? 'text-zinc-300' : 'text-zinc-500'}`}>
                      {done
                        ? 'DONE'
                        : ov
                        ? `OVERDUE · ${hoursText}`
                        : hoursText
                        ? `${due.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} · ${hoursText}`
                        : due.toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}
                    </p>
                    {linkedClass && (
                      <span className="inline-block px-1.5 py-0.5 bg-emerald-950/60 border border-emerald-900 rounded font-sans text-[10px] text-emerald-400 font-bold">
                        {linkedClass.code || linkedClass.name}
                      </span>
                    )}
                    {subtasksTotal > 0 && (
                      <span className={`font-sans text-[10px] rounded px-1.5 py-0.5 bg-zinc-900 ${subtasksDone === subtasksTotal ? 'text-emerald-500' : 'text-zinc-500'}`}>
                        ✓ {subtasksDone}/{subtasksTotal}
                      </span>
                    )}
                  </div>
                </div>
                {(!done || picks.includes(t.id)) && (
                  <button
                    onClick={() => onTogglePick(t.id)}
                    aria-label={picks.includes(t.id) ? `Remove ${t.name} from today's top three` : `Add ${t.name} to today's top three`}
                    aria-pressed={picks.includes(t.id)}
                    className={`tap-target text-sm px-0.5 bg-transparent border-none cursor-pointer ${picks.includes(t.id) ? 'text-amber-300' : 'text-zinc-600 hover:text-zinc-300'}`}
                  >
                    {picks.includes(t.id) ? '★' : '☆'}
                  </button>
                )}
                <div aria-hidden="true" style={{ background: tierCol }} className="w-2 h-2 rounded-full flex-shrink-0" />
                <button onClick={() => onDelete(t.id)} aria-label={`Delete ${t.name}`} className="tap-target font-sans text-[11px] px-1 py-0.5 rounded text-zinc-500 hover:text-red-400 bg-transparent border-none cursor-pointer transition-colors">✕</button>
              </div>
            )
          })
        )}

        {completed.length > hiddenCompleted && (
          <button
            onClick={() => setShowCompleted(!showCompleted)}
            className="w-full p-2.5 bg-zinc-900/60 hover:bg-zinc-800/70 border-2 border-zinc-800 rounded-lg text-zinc-400 cursor-pointer font-sans text-[11px] font-bold transition-colors duration-150"
          >
            {showCompleted ? '− SHOW LESS' : `+ SHOW ${completed.length - hiddenCompleted} MORE COMPLETED`}
          </button>
        )}
      </div>
    </div>
  )
}
