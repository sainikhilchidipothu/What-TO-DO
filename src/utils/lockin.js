// Pure logic behind the lock-in features: daily top three, end-of-day review
// and focus stats. Kept out of components so it can be unit tested.

import { dk } from './date.js'
import { taskDoneOnDate, weekStart } from './roadmap.js'

const addDays = (dateKey, n) => {
  const d = new Date(`${dateKey}T12:00:00`)
  d.setDate(d.getDate() + n)
  return dk(d)
}

// Done on or before `dateKey`. Tasks finished before doneAt existed count as on time.
const doneBy = (task, dateKey) =>
  task.recurring?.frequency ? taskDoneOnDate(task, dateKey) : Boolean(task.done && (!task.doneAt || task.doneAt <= dateKey))

/** A day counts when it had picks and every picked task that still exists was done that day. */
export function topThreeComplete(picks, tasks, dateKey) {
  const picked = (picks?.[dateKey] || []).map((id) => tasks.find((t) => t.id === id)).filter(Boolean)
  return picked.length > 0 && picked.every((t) => doneBy(t, dateKey))
}

/** Consecutive completed days ending today, or yesterday while today is still in progress. */
export function topThreeStreak(picks, tasks, today) {
  let day = topThreeComplete(picks, tasks, today) ? today : addDays(today, -1)
  let streak = 0
  while (streak < 366 && topThreeComplete(picks, tasks, day)) { streak++; day = addDays(day, -1) }
  return streak
}

/** Non-recurring tasks due today or earlier that are still open. Recurring ones come back on their own. */
export function unfinishedToday(tasks, today) {
  return tasks.filter((t) => !t.recurring?.frequency && !t.done && t.due && t.due.slice(0, 10) <= today)
}

/** Same time of day, tomorrow. */
export const moveToTomorrow = (task, today) => ({ ...task, due: `${addDays(today, 1)}${task.due.slice(10)}` })

/** Focus minutes for the week starting `start`: total, per day (Mon..Sun), per task and per class. */
export function focusStats(sessions, tasks, classes, start = weekStart()) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i))
  const week = (sessions || []).filter((s) => s.type !== 'break' && days.includes(dk(new Date(s.startedAt))))
  const sum = (rows) => rows.reduce((n, s) => n + Number(s.minutes || 0), 0)
  const group = (key, list, label) => list
    .map((item) => ({ id: item.id, name: label(item), minutes: sum(week.filter((s) => s[key] === item.id)) }))
    .filter((x) => x.minutes > 0)
    .sort((a, b) => b.minutes - a.minutes)
  return {
    total: sum(week),
    byDay: days.map((date) => ({ date, minutes: sum(week.filter((s) => dk(new Date(s.startedAt)) === date)) })),
    byTask: group('taskId', tasks, (t) => t.name),
    byClass: group('classId', classes, (c) => c.code || c.name),
  }
}
