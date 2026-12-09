// Which reminders are due for one user right now. Plain JS with no imports so
// the edge function (Deno) and the unit tests (Vitest) run the same code.
// Rules and notification tags match the in-app reminders in src/App.jsx, so a
// reminder shown by an open tab and by push replaces itself instead of doubling.

const HOUR = 3600000
const SHUTDOWN_HOUR = 20
// shortcut: skips overdue tasks older than 2 days so turning push on does not dump a backlog; make it a setting if wanted.
const OVERDUE_LOOKBACK = 48 * HOUR

/** Wall-clock parts of `epoch` in `timeZone`. */
function wallClock(epoch, timeZone) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short',
  }).formatToParts(new Date(epoch)).map((p) => [p.type, p.value]))
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    hour: Number(parts.hour),
    minute: Number(parts.minute),
    weekday: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(parts.weekday),
  }
}

/** Epoch ms for a wall-clock "YYYY-MM-DDTHH:mm" in `timeZone` (DST-safe). */
export function zonedToEpoch(local, timeZone) {
  const [d, t = '00:00'] = local.split('T')
  const [y, mo, da] = d.split('-').map(Number)
  const [h, mi] = t.split(':').map(Number)
  const asUtc = Date.UTC(y, mo - 1, da, h, mi)
  let epoch = asUtc
  for (let i = 0; i < 2; i++) {
    const w = wallClock(epoch, timeZone)
    const [wy, wmo, wda] = w.date.split('-').map(Number)
    epoch += asUtc - Date.UTC(wy, wmo - 1, wda, w.hour, w.minute)
  }
  return epoch
}

const weekdayOf = (date) => new Date(`${date}T12:00:00Z`).getUTCDay()

function occursOn(task, date) {
  if (task.due?.startsWith(date)) return true
  const r = task.recurring
  if (!r?.frequency || !task.due || date < task.due.slice(0, 10)) return false
  return r.frequency === 'daily' ||
    (r.frequency === 'weekly' && weekdayOf(date) === weekdayOf(task.due.slice(0, 10))) ||
    (r.frequency === 'weekdays' && (r.weekdays || []).includes(weekdayOf(date)))
}

const doneOn = (task, date) => task.recurring?.frequency
  ? Boolean(task.recurringDone?.[date] || (task.done && date === task.due?.slice(0, 10)))
  : Boolean(task.done)

const addDay = (date, n) => new Date(Date.parse(`${date}T12:00:00Z`) + n * 24 * HOUR).toISOString().slice(0, 10)

/** Returns [{ tag, title, body }] for everything due at `now` (epoch ms) in `timeZone`. */
export function dueReminders(state, now, timeZone) {
  const out = []
  const today = wallClock(now, timeZone)
  const tasks = state?.tasks || []

  for (const task of tasks) {
    if (!task.due) continue
    const dates = task.recurring?.frequency ? [today.date, addDay(today.date, 1)].filter((d) => occursOn(task, d)) : [task.due.slice(0, 10)]
    for (const date of dates) {
      if (doneOn(task, date)) continue
      const due = zonedToEpoch(task.recurring?.frequency ? `${date}${task.due.slice(10)}` : task.due, timeZone)
      const key = `task:${task.id}:${date}`
      if (due > now && due - now <= 24 * HOUR) out.push({ tag: `${key}:24h`, title: 'Task due within 24 hours', body: task.name })
      if (due <= now && now - due <= OVERDUE_LOOKBACK) out.push({ tag: `${key}:overdue`, title: 'Task overdue', body: `${task.name} needs your attention.` })
    }
  }

  const nowMinutes = today.hour * 60 + today.minute
  for (const c of state?.classes || []) {
    if (!c.time || !c.days?.includes(today.weekday)) continue
    const [h, m] = c.time.split(':').map(Number)
    const until = h * 60 + m - nowMinutes
    if (until > 0 && until <= 10) out.push({ tag: `class:${c.id}:${today.date}`, title: 'Class starting soon', body: `${c.name} starts at ${c.time}.` })
  }

  const open = tasks.filter((t) => !t.recurring?.frequency && !t.done && t.due && t.due.slice(0, 10) <= today.date)
  if (today.hour >= SHUTDOWN_HOUR && state?.lastShutdown !== today.date && open.length) {
    out.push({ tag: `shutdown:${today.date}`, title: 'Time to wrap up', body: `${open.length} task${open.length > 1 ? 's' : ''} still open today.` })
  }
  return out
}
