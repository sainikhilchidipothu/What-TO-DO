// ─── DayPreviewCard ───────────────────────────────────────────────────────────
// Floating card that appears when hovering a day on the macro view.

import { getTaskPriorityColor } from '../../theme.js'
import { CAT_COLORS } from '../../constants.js'
import { isOverdue } from '../../utils/date.js'
import { getDayPreview } from '../../utils/semester.js'
import { BookOpen, NotebookPen, Repeat, Target, TreePalm } from 'lucide-react'

export function DayPreviewCard({ dateKey, state, position }) {
  const preview = getDayPreview(dateKey, state)
  const date = new Date(dateKey + 'T00:00:00')
  const dateStr = date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })

  const pendingTasks = preview.tasks.filter((t) => !t.done)
  const completedGoals = state.history[dateKey]?.length || 0
  const isTargetDay = dateKey === state.targetDate
  const isEmpty = !preview.isVacation && !preview.hasClass && preview.goals.length === 0 && pendingTasks.length === 0 && !preview.hasJournal

  // Keep the card on-screen — clamp to viewport
  const MAX_W = 340
  const x = Math.min(position.x, window.innerWidth - MAX_W - 12)
  const y = Math.min(position.y, window.innerHeight - 200)

  return (
    <div
      style={{ left: x, top: y, maxWidth: MAX_W, borderColor: isTargetDay ? '#a1a1aa' : '#71717a' }}
      className="absolute z-[1000] bg-zinc-900 border-2 rounded-xl p-4 min-w-[240px] shadow-floating pointer-events-none"
    >
      <p className="font-sans text-sm text-white mb-3 font-bold tracking-wide">{dateStr}</p>

      {isTargetDay && (
        <div className="flex items-center gap-3 mb-3 px-3 py-3 bg-zinc-800 rounded-lg border-2 border-zinc-500">
          <Target size={16} className="text-zinc-300" aria-hidden="true" />
          <span className="font-sans text-[13px] text-zinc-300 font-bold tracking-wide">THE DAY!</span>
        </div>
      )}

      {isEmpty ? (
        <div className="px-3 py-3 bg-zinc-800/60 rounded-lg border-2 border-zinc-700 text-center">
          <p className="font-sans text-xs text-zinc-500 font-medium">Nothing scheduled</p>
        </div>
      ) : (
        <>
          {preview.isVacation && (
            <Row icon={<TreePalm size={14} />} color="#ddd" label="Vacation day" />
          )}
          {preview.hasClass && (
            <Row icon={<BookOpen size={14} />} color="#ddd" label="Class scheduled" />
          )}
          {preview.goals.length > 0 && (
            <div className="mb-3">
              <p className="font-sans text-[11px] text-zinc-400 mb-2 tracking-wide font-bold">
                GOALS ({completedGoals}/{preview.goals.length})
              </p>
              {preview.goals.slice(0, 3).map((g) => (
                <div key={g.id} className="flex items-center gap-2 mb-1 px-2 py-1 bg-zinc-800/60 rounded-md">
                  <div style={{ background: CAT_COLORS[g.category] || '#888' }} className="w-2 h-2 rounded-full flex-shrink-0" />
                  <span className="font-sans text-[11px] text-zinc-200">{g.name}</span>
                </div>
              ))}
              {preview.goals.length > 3 && (
                <p className="font-sans text-[11px] text-zinc-500 mt-1 ml-2">+{preview.goals.length - 3} more</p>
              )}
            </div>
          )}
          {pendingTasks.length > 0 && (
            <div className="mb-3">
              <p className="font-sans text-[11px] text-zinc-400 mb-2 tracking-wide font-bold">
                TASKS ({pendingTasks.length})
              </p>
              {pendingTasks.slice(0, 3).map((t) => (
                <div key={t.id} className="flex items-center gap-2 mb-1 px-2 py-1 bg-zinc-800/60 rounded-md">
                  <div style={{ background: isOverdue(t.occurrenceDue || t.due, t.done) ? '#c27676' : getTaskPriorityColor(t.tier) }} className="w-2 h-2 rounded-full flex-shrink-0" />
                  <span className="font-sans text-[11px] text-zinc-200">{t.name}</span>
                  {isOverdue(t.occurrenceDue || t.due, t.done) && <span className="ml-auto text-[11px] text-[#e0a0a0] font-bold">LATE</span>}
                  {t.recurringInstance && <Repeat size={12} className="ml-auto text-zinc-400" aria-label="Recurring task" />}
                </div>
              ))}
              {pendingTasks.length > 3 && (
                <p className="font-sans text-[11px] text-zinc-500 mt-1 ml-2">+{pendingTasks.length - 3} more</p>
              )}
            </div>
          )}
          {preview.hasJournal && (
            <Row icon={<NotebookPen size={14} />} color="#ddd" label="Journal entry" />
          )}
        </>
      )}
    </div>
  )
}

function Row({ icon, color, label, bg = 'rgba(43,43,43,0.6)', borderColor = '#3f3f3f' }) {
  return (
    <div style={{ background: bg, borderColor }} className="flex items-center gap-3 mb-3 px-3 py-2 rounded-lg border-2">
      <span className="text-zinc-300" aria-hidden="true">{icon}</span>
      <span style={{ color }} className="font-sans text-xs font-semibold">{label}</span>
    </div>
  )
}
