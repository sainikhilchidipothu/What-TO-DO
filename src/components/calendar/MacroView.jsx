// ─── MacroView ────────────────────────────────────────────────────────────────
// Year overview: 12 mini calendars in a grid. Each day shows completion
// color, priority dots for tasks, class/journal indicators. Semester-aware:
// class indicators only appear on dates inside the active semester window.

import { useEffect, useRef } from 'react'
import { compBg, compColor } from '../../theme.js'
import { DAYS_SHORT, MONTHS } from '../../constants.js'
import { isVacDay, todayKey } from '../../utils/date.js'
import { getDayPreview, hasClassOnDay } from '../../utils/semester.js'
import { habitAppliesOn } from '../../utils/helpers.js'
import { BookOpen, Target } from 'lucide-react'

export function MacroView({ year, state, onMonth, onHover, onHoverEnd }) {
  const todStr = new Date().toLocaleDateString('en-CA')
  const vm = state.vacationMode
  const initialMonthRef = useRef(null)
  const hasScrolledToCurrentMonth = useRef(false)

  useEffect(() => {
    if (!hasScrolledToCurrentMonth.current && year === new Date().getFullYear()) {
      initialMonthRef.current?.scrollIntoView({ block: 'center', behavior: 'instant' })
      hasScrolledToCurrentMonth.current = true
    }
  }, [year])

  return (
    <div className="macro-grid grid grid-cols-[repeat(2,minmax(0,1fr))] gap-5 max-w-[1600px] mx-auto">
      {Array.from({ length: 12 }, (_, m) => {
        const dim = new Date(year, m + 1, 0).getDate()
        const off = new Date(year, m, 1).getDay()
        let mDone = 0
        let mPoss = 0

        for (let d = 1; d <= dim; d++) {
          const k = `${year}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
          const ag = state.habits.filter((h) => habitAppliesOn(h, k))
          mPoss += ag.length
          mDone += (state.history[k] || []).filter((id) => ag.some((h) => h.id === id)).length
        }

        const mpct = mPoss > 0 ? Math.round((mDone / mPoss) * 100) : 0
        const pColor = mpct >= 80 ? '#79a887' : mpct >= 50 ? '#c0a35e' : '#c27676'

        return (
          <button
            key={m}
            ref={m === new Date().getMonth() && year === new Date().getFullYear() ? initialMonthRef : null}
            onClick={() => onMonth(m)}
            aria-label={`View ${MONTHS[m]} ${year} in detail`}
            className="bg-zinc-900/70 border border-zinc-800 hover:border-zinc-600 hover:bg-zinc-800/70 rounded-2xl p-6 cursor-pointer transition-all duration-200 text-left font-sans min-w-0"
          >
            <p className="font-sans text-[15px] font-bold tracking-[0.2em] text-white mb-5 text-center">
              {MONTHS[m].toUpperCase()}
            </p>

            <div className="grid grid-cols-[repeat(7,minmax(0,1fr))] gap-2 mb-4">
              {DAYS_SHORT.map((d) => (
                <div key={d} className="text-center text-xs text-zinc-500 font-sans font-bold py-1">
                  {d[0]}
                </div>
              ))}
              {Array.from({ length: off }, (_, i) => <div key={'e' + i} />)}
              {Array.from({ length: dim }, (_, i) => {
                const d = i + 1
                const k = `${year}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
                const hist = state.history[k] || []
                const isTod = k === todStr
                const isTar = k === state.targetDate
                const isVac = isVacDay(k, vm)
                const ag = state.habits.filter((h) => habitAppliesOn(h, k))
                const done = hist.filter((id) => ag.some((h) => h.id === id)).length
                const pct = ag.length > 0 ? done / ag.length : 0

                const preview = getDayPreview(k, state)
                const hasClass = hasClassOnDay(k, state.classes, state)
                const dayTasks = preview.tasks.filter((t) => !t.done)
                const taskCount = dayTasks.length
                const overdueCount = dayTasks.filter(() => k < todStr).length
                const hasJournal = preview.hasJournal

                if (isVac) {
                  return (
                    <div
                      key={d}
                      role="button"
                      tabIndex={-1}
                      onClick={(e) => { e.stopPropagation(); onHoverEnd?.(); onMonth(m) }}
                      onMouseEnter={(e) => onHover?.(k, { x: e.clientX + 15, y: e.clientY + 15 })}
                      onMouseLeave={() => onHoverEnd?.()}
                      onMouseMove={(e) => onHover?.(k, { x: e.clientX + 15, y: e.clientY + 15 })}
                      className="calendar-day-cell w-full rounded-md flex flex-col items-center justify-between px-1 py-1 bg-zinc-950 border border-zinc-600 opacity-50 relative cursor-pointer"
                    >
                      <span className="font-sans text-[13px] text-zinc-400 font-bold">{d}</span>
                    </div>
                  )
                }

                const bg = done > 0 ? compBg(pct) : isTod ? '#3f3f3f' : '#121212'
                const borderColor = isTar ? '#a1a1aa' : isTod ? '#71717a' : '#2b2b2b'
                const borderWidth = isTar ? 2 : 1

                return (
                  <div
                    key={d}
                    role="button"
                    tabIndex={-1}
                    onClick={(e) => { e.stopPropagation(); onHoverEnd?.(); onMonth(m) }}
                    onMouseEnter={(e) => onHover?.(k, { x: e.clientX + 15, y: e.clientY + 15 })}
                    onMouseLeave={() => onHoverEnd?.()}
                    onMouseMove={(e) => onHover?.(k, { x: e.clientX + 15, y: e.clientY + 15 })}
                    style={{ borderColor, borderWidth, background: isTar ? '#27272a' : bg }}
                    className="calendar-day-cell w-full rounded-md border-solid flex flex-col items-center justify-between px-1 py-1 relative cursor-pointer"
                  >
                    {isTar && <Target size={10} className="absolute top-0 right-0 text-zinc-300" aria-hidden="true" />}
                    <span
                      style={{ color: isTar ? '#f4f4f5' : done > 0 ? compColor(pct) : undefined }}
                      className={`font-sans text-[13px] font-bold leading-none ${!isTar && done === 0 ? (isTod ? 'text-white' : 'text-zinc-500') : ''}`}
                    >
                      {d}
                    </span>
                    <div className="calendar-day-footer flex min-h-[10px] w-full justify-center items-center gap-1">
                      {hasClass && <BookOpen size={8} className="text-zinc-400" aria-hidden="true" />}
                      {taskCount > 0 && (
                        <div
                          title={`${taskCount} task${taskCount !== 1 ? 's' : ''} scheduled${overdueCount ? `, ${overdueCount} overdue` : ''}`}
                          className="task-day-badge"
                          style={{ borderColor: overdueCount ? '#c27676' : '#8e8e93', color: overdueCount ? '#e0a0a0' : undefined }}
                        >
                          {overdueCount ? `LATE ${overdueCount > 1 ? overdueCount : ''}` : `TASK${taskCount > 1 ? ` ${taskCount}` : ''}`}
                        </div>
                      )}
                      {hasJournal && <div className="w-2 h-2 rounded-full bg-white border-2 border-zinc-900" />}
                    </div>
                  </div>
                )
              })}
            </div>

            <div>
              <div className="flex justify-between mb-2">
                <span className="font-sans text-[11px] text-zinc-500 tracking-wide font-bold">COMPLETION</span>
                <span style={{ color: mpct > 0 ? pColor : '#a1a1aa' }} className="font-sans text-xs font-bold">{mpct}%</span>
              </div>
              <div className="h-[5px] bg-zinc-800 rounded-md">
                <div style={{ width: `${mpct}%`, background: pColor }} className="h-[5px] rounded-md transition-[width] duration-500" />
              </div>
            </div>
          </button>
        )
      })}
    </div>
  )
}
