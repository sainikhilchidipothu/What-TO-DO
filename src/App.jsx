// ─── App.jsx ──────────────────────────────────────────────────────────────────
// Top-level orchestrator. Holds the modal dispatch state and the handlers that
// mutate app state. Everything else lives in its own component.

import { useState, useEffect, useCallback, useRef } from 'react'
import { DEFAULT_STATE } from './constants.js'
import { clearState, exportToFile, importFromFile } from './utils/storage.js'
import { daysLeft, todayKey, isVacDay, vacationDays, getVacationStatus, uid } from './utils/date.js'

import { useAppState } from './hooks/useAppState.js'
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts.js'
import { useUrgentTasks } from './hooks/useUrgentTasks.js'
import { useToast } from './hooks/useToast.js'
import { useAuth, accountName } from './hooks/useAuth.js'
import { useCloudSync } from './hooks/useCloudSync.js'
import { taskDoneOnDate, taskDueOnDate, tasksOnDate, weekStart } from './utils/roadmap.js'

// Components
import { Sidebar } from './components/sidebar/Sidebar.jsx'
import { MacroView } from './components/calendar/MacroView.jsx'
import { MicroView } from './components/calendar/MicroView.jsx'
import { AppHeader } from './components/header/AppHeader.jsx'

import { IntroScreen } from './components/common/IntroScreen.jsx'
import { Toast } from './components/overlays/Toast.jsx'
import { UndoToast } from './components/overlays/UndoToast.jsx'
import { DayPreviewCard } from './components/overlays/DayPreviewCard.jsx'
import { UrgentTasksAlert } from './components/overlays/UrgentTasksAlert.jsx'
import {
  VacationTasksWarning,
  TaskVacationWarning,
  DeleteWarningModal,
} from './components/overlays/WarningModals.jsx'

import {
  HabitModal,
  JournalModal,
  TargetModal,
  VacationModal,
  ClassesModal,
  ClassFormModal,
  InsightsModal,
  FirstTimeSetup,
  NameModal,
} from './components/modals/SmallModals.jsx'
import { TaskModal } from './components/modals/TaskModal.jsx'
import { SemesterModal } from './components/modals/SemesterModal.jsx'
import { RoadmapModal } from './components/modals/RoadmapModal.jsx'
import { CommandPalette } from './components/overlays/CommandPalette.jsx'
import { AccountModal } from './components/account/AccountModal.jsx'
import { ConflictModal } from './components/account/ConflictModal.jsx'
import { notify } from './utils/notify.js'
import { ShutdownModal } from './components/modals/ShutdownModal.jsx'
import { topThreeStreak, unfinishedToday, moveToTomorrow } from './utils/lockin.js'

// shutdown: fixed 8pm review time, make it a setting if people ask for another hour.
const SHUTDOWN_HOUR = 20

export default function App() {
  const [state, setState] = useAppState()
  const [toast, showToast] = useToast()

  // Cloud accounts + cross-device sync (no-op unless Supabase is configured).
  const auth = useAuth()
  const sync = useCloudSync({ configured: auth.configured, user: auth.user, state, setState })

  // ── UI state ─────────────────────────────────────────────────────────────
  const [intro, setIntro] = useState(true)
  const [view, setView] = useState('macro')
  const [calM, setCalM] = useState(new Date().getMonth())
  const [calY, setCalY] = useState(new Date().getFullYear())
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  // Modal dispatch — 'habit', 'task', 'journal', 'target', 'vacation',
  // 'classes', 'class', 'insights', 'noinsights', 'semester', null
  const [modal, setModal] = useState(null)
  const [editId, setEditId] = useState(null)
  const [editCId, setEditCId] = useState(null)
  const [jDate, setJDate] = useState(todayKey())
  const [accountMode, setAccountMode] = useState('signin') // which tab the sign-in modal opens on

  // ── Account & onboarding ─────────────────────────────────────────────────
  // When signed in, the name saved on the account wins over the device copy.
  const signedIn = !!auth.user
  const cloudName = accountName(auth.user)
  const displayName = (signedIn && cloudName) || state.userName
  // Don't decide anything about setup until we know whether cloud data exists.
  const syncSettled = !auth.loading && (!signedIn || (sync.reconciled && !sync.conflict) || sync.status === 'error')
  const needsOnboarding = state.onboarded === false && syncSettled && modal !== 'account'

  const openSignIn = (mode = 'signin') => { setAccountMode(mode); setModal('account') }

  // Open the account modal on its own when the user lands here from a
  // password-reset link, or from an email link that failed (expired etc.).
  useEffect(() => {
    if (auth.recovering || auth.urlError) {
      setIntro(false)
      setModal('account')
    }
  }, [auth.recovering, auth.urlError])

  // Keep the account name and the device name in step, once per account name:
  // adopt the account's name, backfill an account that has none from this
  // device, or ask for one if neither side has it.
  const nameCheckedFor = useRef(null)
  useEffect(() => {
    if (!signedIn || !syncSettled) return
    const key = `${auth.user.id}:${cloudName}`
    if (nameCheckedFor.current === key) return
    nameCheckedFor.current = key
    if (cloudName) {
      if (cloudName !== state.userName) setState({ userName: cloudName })
    } else if (state.userName) {
      auth.updateName(state.userName)
    } else if (state.onboarded !== false) {
      setModal((m) => m ?? 'profileName')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signedIn, syncSettled, cloudName])

  // Hover preview state
  const [hoverDate, setHoverDate] = useState(null)
  const [hoverPos, setHoverPos] = useState({ x: 0, y: 0 })

  // Warnings
  const [vacationWarning, setVacationWarning] = useState({ open: false, taskCount: 0 })
  const [taskVacationWarning, setTaskVacationWarning] = useState(null)
  const [pendingTaskData, setPendingTaskData] = useState(null)
  const [deleteAllWarning, setDeleteAllWarning] = useState(false)

  // Undo
  const [undoItem, setUndoItem] = useState(null)
  const undoTimerRef = useRef(null)

  // Urgent alert dismiss
  const [urgentDismissed, setUrgentDismissed] = useState(false)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [focus, setFocus] = useState(null) // { taskId } while focus mode is open

  // Filter for goals
  const [catFilter, setCatFilter] = useState('all')

  // ── Derived values ───────────────────────────────────────────────────────
  const remaining = daysLeft(state.targetDate)
  const uniqueCats = [...new Set(state.habits.map((h) => h.category).filter(Boolean))]
  const urgentTasks = useUrgentTasks(state.tasks)
  const vm = state.vacationMode
  const activeClasses = state.classes.filter((c) => c.semesterId === state.currentSemesterId)
  const viewState = { ...state, classes: activeClasses }
  const semesters = state.semesters || []
  const today = todayKey()
  const picks = (state.dailyTop3?.[today] || []).filter((id) => state.tasks.some((t) => t.id === id))
  const pickStreak = topThreeStreak(state.dailyTop3, state.tasks, today)
  // Focus mode offers today's starred tasks first, then everything else still open.
  const focusTasks = state.tasks
    .filter((t) => !taskDoneOnDate(t, today))
    .map((t) => ({ ...t, picked: picks.includes(t.id) }))
    .sort((a, b) => b.picked - a.picked)

  useEffect(() => {
    const tick = async () => {
      const now = Date.now()
      const today = todayKey()
      const tomorrowDate = new Date(`${today}T12:00:00`)
      tomorrowDate.setDate(tomorrowDate.getDate() + 1)
      const tomorrow = tomorrowDate.toISOString().slice(0, 10)
      const todayTasks = tasksOnDate(state.tasks, today)
      const occurrences = [
        ...todayTasks,
        ...tasksOnDate(state.tasks, tomorrow).filter((task) => !todayTasks.some((current) => current.id === task.id && current.occurrenceDue === task.occurrenceDue)),
        ...state.tasks.filter((task) => !task.recurring?.frequency && task.due && new Date(task.due).getTime() <= now && !todayTasks.some((current) => current.id === task.id)),
      ]
      for (const task of occurrences) {
        const occurrenceDate = task.recurring?.frequency && task.occurrenceDue ? task.occurrenceDue.slice(0, 10) : task.due?.slice(0, 10)
        if (!occurrenceDate || taskDoneOnDate(task, occurrenceDate)) continue
        const due = new Date(taskDueOnDate(task, occurrenceDate)).getTime()
        const keyBase = `task:${task.id}:${occurrenceDate}`
        if (due > now && due - now <= 24 * 60 * 60 * 1000 && !sessionStorage.getItem(`${keyBase}:24h`)) {
          if (await notify('Task due within 24 hours', task.name, `${keyBase}:24h`)) sessionStorage.setItem(`${keyBase}:24h`, '1')
        }
        if (due <= now && !sessionStorage.getItem(`${keyBase}:overdue`)) {
          if (await notify('Task overdue', `${task.name} needs your attention.`, `${keyBase}:overdue`)) sessionStorage.setItem(`${keyBase}:overdue`, '1')
        }
      }
      for (const c of state.classes) {
        if (!c.time || !c.days?.includes(new Date().getDay())) continue
        const [hour, minute] = c.time.split(':').map(Number)
        const start = new Date(); start.setHours(hour, minute, 0, 0)
        const key = `class:${c.id}:${todayKey()}`
        const until = start.getTime() - now
        // Any time in the last 10 minutes before class counts: background tabs and
        // sleeping laptops tick late, and a one-minute window was easy to skip.
        if (until > 0 && until <= 10 * 60000 && !sessionStorage.getItem(key) && await notify('Class starting soon', `${c.name} starts at ${c.time}.`, key)) sessionStorage.setItem(key, '1')
      }
    }
    tick()
    const id = setInterval(tick, 30000)
    // Catch up as soon as the tab is visible again instead of waiting for a throttled timer.
    const onVisible = () => { if (document.visibilityState === 'visible') tick() }
    document.addEventListener('visibilitychange', onVisible)
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', onVisible) }
  }, [state.tasks, state.classes])

  // ── End-of-day review: opens once after SHUTDOWN_HOUR when tasks are still open ──
  useEffect(() => {
    const check = () => {
      const day = todayKey()
      if (state.onboarded === false || new Date().getHours() < SHUTDOWN_HOUR || state.lastShutdown === day) return
      if (!unfinishedToday(state.tasks, day).length) return
      setModal((m) => m || 'shutdown')
      if (!sessionStorage.getItem(`shutdown:${day}`)) {
        notify('Time to wrap up', 'Decide what happens to the tasks still open today.', `shutdown:${day}`)
          .then((ok) => ok && sessionStorage.setItem(`shutdown:${day}`, '1'))
      }
    }
    check()
    const id = setInterval(check, 60000)
    return () => clearInterval(id)
  }, [state.tasks, state.lastShutdown, state.onboarded])

  // ── Modal helpers ────────────────────────────────────────────────────────
  const close = useCallback(() => { setModal(null); setEditId(null); setEditCId(null) }, [])

  const openHabit = (id = null) => { setEditId(id); setModal('habit') }
  const openTask = (id = null) => { setEditId(id); setModal('task') }
  const openJournal = (ds) => { setJDate(ds); setModal('journal') }
  const openClass = (id = null) => { setEditCId(id); setModal('class') }

  // ── Keyboard shortcuts ───────────────────────────────────────────────────
  const navM = useCallback((delta) => {
    setCalM((prev) => {
      let m = prev + delta
      if (m > 11) { setCalY((cy) => cy + 1); return 0 }
      if (m < 0)  { setCalY((cy) => cy - 1); return 11 }
      return m
    })
  }, [])

  useKeyboardShortcuts({
    modal, view, onClose: close,
    onMacro: () => setView('macro'),
    onNewHabit: () => openHabit(),
    onNewTask: () => openTask(),
    onNewJournal: () => openJournal(todayKey()),
    onNavMonth: navM,
    onPalette: () => setPaletteOpen(true),
  })

  // ── Auto-archive past vacations ──────────────────────────────────────────
  useEffect(() => {
    const status = getVacationStatus(state.vacationMode)
    if (status?.isPast && state.vacationMode.active) {
      const days = vacationDays(state.vacationMode)
      setState((prev) => ({
        ...prev,
        vacationMode: { active: false, startDate: null, endDate: null },
        vacationHistory: [
          ...(prev.vacationHistory || []),
          { startDate: prev.vacationMode.startDate, endDate: prev.vacationMode.endDate, days },
        ],
      }))
      showToast('Vacation completed ✓')
    }
  }, [state.vacationMode, setState, showToast])

  // ── HABIT HANDLERS ───────────────────────────────────────────────────────
  const saveHabit = (data) => {
    const dup = state.habits.some((h) => h.name.toLowerCase() === data.name.toLowerCase() && h.id !== editId)
    if (dup) { showToast('Goal already exists!', 'err'); return }
    setState((prev) =>
      editId
        ? { ...prev, habits: prev.habits.map((h) => (h.id === editId ? { ...h, ...data } : h)) }
        : { ...prev, habits: [...prev.habits, { id: uid(), ...data, pinned: false }] }
    )
    close()
    showToast(editId ? 'Goal updated ✓' : 'Goal added ✓')
  }

  const delHabit = (id) => {
    const habit = state.habits.find((h) => h.id === id)
    if (!habit) return
    setState((prev) => {
      const h = { ...prev.history }
      Object.keys(h).forEach((k) => {
        h[k] = h[k].filter((x) => x !== id)
        if (!h[k].length) delete h[k]
      })
      return { ...prev, habits: prev.habits.filter((x) => x.id !== id), history: h }
    })
    setUndoItem({ type: 'habit', item: habit })
    clearTimeout(undoTimerRef.current)
    undoTimerRef.current = setTimeout(() => setUndoItem(null), 5000)
  }

  const togglePin = (id) =>
    setState((prev) => ({ ...prev, habits: prev.habits.map((h) => (h.id === id ? { ...h, pinned: !h.pinned } : h)) }))

  const toggleHist = (hid, ds) =>
    setState((prev) => {
      const h = { ...prev.history }
      const arr = [...(h[ds] || [])]
      const i = arr.indexOf(hid)
      if (i >= 0) arr.splice(i, 1)
      else arr.push(hid)
      if (!arr.length) delete h[ds]
      else h[ds] = arr
      return { ...prev, history: h }
    })

  // ── TASK HANDLERS ────────────────────────────────────────────────────────
  const saveTask = (data) => {
    if (isVacDay(data.date, state.vacationMode)) {
      setPendingTaskData({ ...data, editId })
      setTaskVacationWarning(data.date)
      return
    }
    confirmSaveTask({ ...data, editId })
  }

  const confirmSaveTask = (data) => {
    setState((prev) =>
      data.editId
        ? { ...prev, tasks: prev.tasks.map((t) => (t.id === data.editId ? { ...t, name: data.name, due: data.due, tier: data.tier, subtasks: data.subtasks, classId: data.classId, recurring: data.recurring || null } : t)) }
        : { ...prev, tasks: [...prev.tasks, { id: uid(), name: data.name, due: data.due, tier: data.tier, done: false, subtasks: data.subtasks, classId: data.classId, recurring: data.recurring || null }] }
    )
    setTaskVacationWarning(null)
    setPendingTaskData(null)
    close()
    showToast(data.editId ? 'Task updated ✓' : 'Task added ✓')
  }

  const delTask = (id) => {
    const task = state.tasks.find((t) => t.id === id)
    if (!task) return
    setState((prev) => ({ ...prev, tasks: prev.tasks.filter((t) => t.id !== id) }))
    setUndoItem({ type: 'task', item: task })
    clearTimeout(undoTimerRef.current)
    undoTimerRef.current = setTimeout(() => setUndoItem(null), 5000)
  }

  const togTask = (id, occurrenceDate = todayKey()) => {
    const task = state.tasks.find((t) => t.id === id)
    const wasCompleted = taskDoneOnDate(task, occurrenceDate)
    setState((prev) => {
      const newXP = !wasCompleted ? prev.xp + 10 : Math.max(0, prev.xp - 10)
      return {
        ...prev,
        tasks: prev.tasks.map((t) => {
          if (t.id !== id) return t
          if (!t.recurring?.frequency) return { ...t, done: !t.done, doneAt: t.done ? null : todayKey() }
          const recurringDone = { ...(t.recurringDone || {}) }
          if (wasCompleted) delete recurringDone[occurrenceDate]
          else recurringDone[occurrenceDate] = true
          return { ...t, recurringDone }
        }),
        xp: newXP,
        level: Math.floor(newXP / 100) + 1,
      }
    })
    if (!wasCompleted) showToast('+10 XP — task completed ✓')
  }

  const togglePick = (id) => {
    if (!picks.includes(id) && picks.length >= 3) { showToast('Today already has 3. Unstar one first.', 'err'); return }
    const next = picks.includes(id) ? picks.filter((x) => x !== id) : [...picks, id]
    setState((prev) => ({ ...prev, dailyTop3: { ...(prev.dailyTop3 || {}), [today]: next } }))
  }

  const moveTasksToTomorrow = (ids) => {
    setState((prev) => ({ ...prev, tasks: prev.tasks.map((t) => (ids.includes(t.id) ? moveToTomorrow(t, todayKey()) : t)) }))
    showToast(ids.length > 1 ? `Moved ${ids.length} tasks to tomorrow` : 'Moved to tomorrow')
  }

  const finishShutdown = () => {
    setState((prev) => ({ ...prev, lastShutdown: todayKey() }))
    close()
  }

  const undoDelete = () => {
    if (!undoItem) return
    if (undoItem.type === 'habit') setState((prev) => ({ ...prev, habits: [...prev.habits, undoItem.item] }))
    if (undoItem.type === 'task')  setState((prev) => ({ ...prev, tasks: [...prev.tasks, undoItem.item] }))
    clearTimeout(undoTimerRef.current)
    setUndoItem(null)
  }

  // ── JOURNAL ──────────────────────────────────────────────────────────────
  const saveJournal = (text) => {
    setState((prev) => {
      const j = { ...prev.journal }
      if (text) j[jDate] = { text }
      else delete j[jDate]
      return { ...prev, journal: j }
    })
    close()
    showToast(text ? 'Journal saved ✓' : 'Entry deleted')
  }

  // ── CLASS ────────────────────────────────────────────────────────────────
  const saveClass = (data) => {
    const cls = { id: editCId || uid(), semesterId: data.semesterId || state.currentSemesterId, ...data }
    setState((prev) =>
      editCId
        ? { ...prev, classes: prev.classes.map((c) => (c.id === editCId ? cls : c)) }
        : { ...prev, classes: [...prev.classes, cls] }
    )
    setModal('classes')
    setEditCId(null)
    showToast(editCId ? 'Class updated ✓' : 'Class added ✓')
  }

  const delClass = (id) => {
    setState((prev) => ({ ...prev, classes: prev.classes.filter((c) => c.id !== id) }))
    showToast('Class deleted')
  }

  // ── VACATION ─────────────────────────────────────────────────────────────
  const saveVacation = ({ start, end }) => {
    if (!start || !end || start > end) { showToast('Check dates', 'err'); return }
    const tasksInPeriod = state.tasks.filter((t) => {
      if (!t.due || t.done) return false
      const td = t.due.split('T')[0]
      return td >= start && td <= end
    })
    if (tasksInPeriod.length > 0) {
      setVacationWarning({ open: true, taskCount: tasksInPeriod.length, pending: { start, end } })
      return
    }
    confirmVacation(start, end)
  }

  const confirmVacation = (start, end) => {
    setState({ vacationMode: { active: true, startDate: start, endDate: end } })
    setVacationWarning({ open: false, taskCount: 0 })
    close()
    showToast('Vacation scheduled ✓')
  }

  const deleteVacation = () => {
    setState((prev) => ({ ...prev, vacationMode: { active: false, startDate: null, endDate: null } }))
    close()
    showToast('Vacation deleted')
  }

  // ── SEMESTER ─────────────────────────────────────────────────────────────
  const saveSemester = (data) => {
    setState((prev) => {
      const currentSemesterId = prev.currentSemesterId || 'legacy-semester'
      const isNewSemester =
        data.semesterActive &&
        (!prev.semesterActive ||
          prev.semesterName !== data.semesterName ||
          prev.semesterStart !== data.semesterStart ||
          prev.semesterEnd !== data.semesterEnd)
      const nextId = isNewSemester ? uid() : currentSemesterId
      const record = {
        id: nextId,
        name: data.semesterName || 'Unnamed semester',
        startDate: data.semesterStart,
        endDate: data.semesterEnd,
        active: data.semesterActive,
      }
      const existing = (prev.semesters || []).filter((s) => s.id !== nextId)
      return {
        ...prev,
        ...data,
        currentSemesterId: nextId,
        semesters: [...existing, record],
      }
    })
    close()
    showToast(data.semesterActive ? 'Semester saved ✓' : 'Semester updated')
  }

  const clearSemester = () => {
    setState((prev) => ({
      ...prev,
      semesterName: '', semesterStart: '', semesterEnd: '', semesterActive: false,
      // Start a fresh class scope after clearing, while retaining the old
      // semester's classes in storage for historical backups.
      currentSemesterId: uid(),
    }))
    close()
    showToast('Semester cleared')
  }

  // ── TARGET ───────────────────────────────────────────────────────────────
  const saveTarget = (date) => {
    setState({ targetDate: date })
    close()
    showToast('Target updated ✓')
  }

  // ── EXPORT / IMPORT / DELETE ALL ─────────────────────────────────────────
  const handleImport = async (e) => {
    const file = e.target.files[0]
    if (!file) return
    try {
      const data = await importFromFile(file)
      setState(data)
      showToast('Imported ✓')
    } catch {
      showToast('Invalid file', 'err')
    }
    e.target.value = '' // reset so same file can be selected twice
  }

  const handleDeleteAll = () => {
    setState(DEFAULT_STATE)
    clearState()
    setDeleteAllWarning(false)
    showToast('All data deleted')
  }

  const saveGrade = (grade) => setState((prev) => ({ ...prev, grades: [...(prev.grades || []), grade] }))
  const saveReview = (review) => setState((prev) => ({ ...prev, weeklyReviews: { ...(prev.weeklyReviews || {}), [weekStart()]: review } }))

  // ── ONBOARDING & NAME ────────────────────────────────────────────────────
  // Saves the name on this device and, when signed in, on the account too.
  // Returns the Supabase result so callers can show its error.
  const saveName = async (name) => {
    const clean = name.trim()
    if (signedIn) {
      const res = await auth.updateName(clean)
      if (res.error) return res
    }
    setState({ userName: clean })
    return {}
  }

  const saveUserName = async (name) => {
    const res = await saveName(name)
    if (res.error) { showToast('Could not save your name', 'err'); return }
    close()
    showToast('Name updated ✓')
  }

  const completeOnboarding = (date, name) => {
    setState((prev) => ({ ...prev, targetDate: date, userName: name.trim(), onboarded: true }))
    if (signedIn) auth.updateName(name)
    showToast(`Welcome, ${name.trim().split(/\s+/)[0]}`)
  }

  // ── RENDER ───────────────────────────────────────────────────────────────
  // Close mobile drawer whenever a sidebar action runs — cleanest UX.
  const withDrawerClose = (fn) => (...args) => { setMobileMenuOpen(false); return fn(...args) }

  const editingHabit = editId ? state.habits.find((h) => h.id === editId) : null
  const editingTask = editId ? state.tasks.find((t) => t.id === editId) : null
  const editingClass = editCId ? state.classes.find((c) => c.id === editCId) : null

  // Build the "initial" object for the task modal from the editingTask
  let taskInitial = null
  if (editingTask) {
    const dt = new Date(editingTask.due)
    let h = dt.getHours()
    const ap = h >= 12 ? 'PM' : 'AM'
    h = h % 12 || 12
    taskInitial = {
      name: editingTask.name,
      date: new Date(editingTask.due).toLocaleDateString('en-CA'),
      hour: String(h).padStart(2, '0'),
      min: String(dt.getMinutes()).padStart(2, '0'),
      ampm: ap,
      tier: editingTask.tier,
      subtasks: editingTask.subtasks || [],
      classId: editingTask.classId || '',
      recurring: editingTask.recurring || null,
    }
  }

  const showUrgentAlert = !urgentDismissed && urgentTasks.length > 0
  const jumpToToday = () => {
    const now = new Date()
    setCalY(now.getFullYear())
    setCalM(now.getMonth())
    setView('micro')
  }

  return (
    <div className="app-container flex flex-row h-screen bg-zinc-950 text-white font-sans overflow-hidden">
      {needsOnboarding && (
        <FirstTimeSetup
          initialName={displayName}
          signedInEmail={auth.user?.email}
          onSignIn={auth.configured && !signedIn ? () => openSignIn('signin') : undefined}
          onComplete={completeOnboarding}
        />
      )}
      {intro && !needsOnboarding && state.onboarded !== false && (
        <IntroScreen targetDate={state.targetDate} remaining={remaining} onContinue={() => setIntro(false)} />
      )}

      <Sidebar
        state={viewState}
        year={calY}
        remaining={remaining}
        uniqueCats={uniqueCats}
        catFilter={catFilter}
        setCatFilter={setCatFilter}
        urgentTasks={urgentTasks}
        mobileOpen={mobileMenuOpen}
        setMobileOpen={setMobileMenuOpen}
        onOpenTarget={withDrawerClose(() => setModal('target'))}
        onOpenSemester={withDrawerClose(() => setModal('semester'))}
        onOpenVacation={withDrawerClose(() => setModal('vacation'))}
        onOpenClasses={withDrawerClose(() => setModal('classes'))}
        onSetTimerPresets={(p) => setState({ timerPresets: p })}
        onToggleHabit={toggleHist}
        onEditHabit={openHabit}
        onDeleteHabit={delHabit}
        onTogglePinHabit={togglePin}
        onAddHabit={() => openHabit()}
        onAddTask={() => openTask()}
        onEditTask={openTask}
        onDeleteTask={delTask}
        onToggleTask={togTask}
        onPomodoroComplete={(type) => {
          if (type !== 'focus') { notify('Break over', 'Back to it.', 'pomodoro'); return }
          const task = state.tasks.find((t) => t.id === focus?.taskId)
          setState((prev) => ({ ...prev, pomodoroSessions: [...(prev.pomodoroSessions || []), { id: uid(), startedAt: new Date(Date.now() - prev.timerPresets.focus * 60000).toISOString(), minutes: prev.timerPresets.focus, type: 'focus', taskId: task?.id, classId: task?.classId || undefined }] }))
          notify('Pomodoro complete', 'Great work. Time for a break.', 'pomodoro')
          showToast('Session complete ✓')
        }}
        focus={focus}
        focusTasks={focusTasks}
        onFocusChange={setFocus}
        picks={picks}
        pickStreak={pickStreak}
        onTogglePick={togglePick}
      />

      <main className="app-main flex-1 flex flex-col overflow-hidden bg-zinc-950">
        <AppHeader
          view={view}
          setView={setView}
          calM={calM}
          calY={calY}
          onPrev={() => { if (view === 'micro') navM(-1); else setCalY((y) => y - 1) }}
          onNext={() => { if (view === 'micro') navM(1); else setCalY((y) => y + 1) }}
          onToday={jumpToToday}
          onToggleMenu={() => setMobileMenuOpen(!mobileMenuOpen)}
          onSearch={() => setPaletteOpen(true)}
          account={{ configured: auth.configured, user: auth.user, name: displayName, email: auth.user?.email || '', syncStatus: sync.status }}
          onOpenAccount={() => setModal(signedIn ? 'account' : 'name')}
          onSignIn={() => openSignIn('signin')}
          onSignOut={async () => { await auth.signOut(); showToast('Signed out · your data stays on this device') }}
          onReview={() => setModal('roadmap')}
          onExport={() => exportToFile(state)}
          onImport={handleImport}
          onClearAll={() => setDeleteAllWarning(true)}
        />

        {/* Hint bar */}
        <div className="hint-bar px-9 py-2 bg-zinc-900 border-b border-zinc-800 flex-shrink-0">
          <span className="font-sans text-[11px] text-zinc-500 tracking-wide font-bold">
            {view === 'micro'
              ? '◀ ▶ navigate months · Esc back to year · click day for details & journal'
              : '◀ ▶ change year · click month to zoom in'}
          </span>
        </div>

        {/* Calendar */}
        <div className="main-content flex-1 overflow-y-auto px-9 py-8 bg-zinc-950">
          {view === 'macro' ? (
            <MacroView
              year={calY}
              state={viewState}
              onMonth={(m) => { setCalM(m); setView('micro') }}
              onHover={(date, pos) => { setHoverDate(date); setHoverPos(pos) }}
              onHoverEnd={() => setHoverDate(null)}
            />
          ) : (
            <MicroView year={calY} month={calM} state={viewState} onToggle={toggleHist} onJournal={openJournal} />
          )}
        </div>
      </main>

      {/* Overlays */}
      {showUrgentAlert && !focus && <UrgentTasksAlert urgentTasks={urgentTasks} onDismiss={() => setUrgentDismissed(true)} />}
      {hoverDate && <DayPreviewCard dateKey={hoverDate} state={state} position={hoverPos} />}
      {undoItem && <UndoToast item={undoItem} onUndo={undoDelete} onDismiss={() => setUndoItem(null)} />}
      <Toast toast={toast} />

      {/* Warning modals */}
      {vacationWarning.open && (
        <VacationTasksWarning
          taskCount={vacationWarning.taskCount}
          onClose={() => setVacationWarning({ open: false, taskCount: 0 })}
          onConfirm={() => confirmVacation(vacationWarning.pending.start, vacationWarning.pending.end)}
        />
      )}
      {taskVacationWarning && pendingTaskData && (
        <TaskVacationWarning
          taskDate={taskVacationWarning}
          onClose={() => { setTaskVacationWarning(null); setPendingTaskData(null) }}
          onConfirm={() => confirmSaveTask(pendingTaskData)}
        />
      )}
      {deleteAllWarning && (
        <DeleteWarningModal onClose={() => setDeleteAllWarning(false)} onConfirm={handleDeleteAll} />
      )}

      {/* Main modals */}
      {modal === 'habit' && (
        <HabitModal editId={editId} initial={editingHabit} onClose={close} onSave={saveHabit} />
      )}
      {modal === 'task' && (
        <TaskModal editId={editId} initial={taskInitial} classes={state.classes} onClose={close} onSave={saveTask} />
      )}
      {modal === 'journal' && (
        <JournalModal date={jDate} initial={state.journal[jDate]?.text || ''} onClose={close} onSave={saveJournal} />
      )}
      {modal === 'target' && (
        <TargetModal initial={state.targetDate} onClose={close} onSave={saveTarget} />
      )}
      {modal === 'vacation' && (
        <VacationModal
          vm={vm}
          initialStart={vm.startDate || ''}
          initialEnd={vm.endDate || ''}
          onClose={close}
          onSave={saveVacation}
          onDelete={deleteVacation}
        />
      )}
      {modal === 'classes' && (
        <ClassesModal
          classes={state.classes}
          onClose={close}
          onAdd={() => openClass()}
          onEdit={(id) => openClass(id)}
          onDelete={delClass}
        />
      )}
      {modal === 'class' && (
        <ClassFormModal
          editId={editCId}
          initial={editingClass}
          semesters={semesters}
          currentSemesterId={state.currentSemesterId}
          onBack={() => { setEditCId(null); setModal('classes') }}
          onSave={saveClass}
        />
      )}
      {modal === 'semester' && (
        <SemesterModal state={viewState} onClose={close} onSave={saveSemester} onClear={clearSemester} />
      )}
      {(modal === 'insights' || modal === 'noinsights') && (
        <InsightsModal state={state} onClose={close} />
      )}
      {modal === 'name' && (
        <NameModal initial={state.userName} onClose={close} onSave={saveUserName} />
      )}
      {modal === 'profileName' && (
        <NameModal
          initial=""
          title="FINISH YOUR PROFILE"
          description="What should we call you? Your name is saved to your account, so it shows up on every device."
          cancelLabel="LATER"
          onClose={close}
          onSave={saveUserName}
        />
      )}
      {modal === 'shutdown' && (
        <ShutdownModal
          tasks={unfinishedToday(state.tasks, today)}
          onDone={(id) => togTask(id)}
          onMove={(id) => moveTasksToTomorrow([id])}
          onMoveAll={() => moveTasksToTomorrow(unfinishedToday(state.tasks, today).map((t) => t.id))}
          onFinish={finishShutdown}
        />
      )}
      {modal === 'roadmap' && <RoadmapModal state={state} onClose={close} onSaveGrade={saveGrade} onSaveReview={saveReview} />}
      {modal === 'account' && (
        <AccountModal
          auth={auth}
          syncStatus={sync.status}
          userName={displayName}
          initialMode={accountMode}
          onSaveName={saveName}
          onClose={close}
        />
      )}
      {sync.conflict && <ConflictModal local={state} cloud={sync.conflict.cloud} onResolve={sync.resolveConflict} />}
      {paletteOpen && <CommandPalette onClose={() => setPaletteOpen(false)} actions={[
        { label: 'New task', shortcut: 'Ctrl+T', run: () => openTask() },
        { label: 'New goal', shortcut: 'Ctrl+N', run: () => openHabit() },
        { label: 'New journal entry', shortcut: 'Ctrl+J', run: () => openJournal(todayKey()) },
        { label: 'Manage classes', run: () => setModal('classes') },
        { label: 'Weekly review and analytics', run: () => setModal('roadmap') },
        { label: 'Focus mode', run: () => setFocus({ taskId: focusTasks[0]?.id || '' }) },
        { label: 'End-of-day review', run: () => setModal('shutdown') },
      ]} />}
    </div>
  )
}
