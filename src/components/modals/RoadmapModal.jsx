import { useMemo, useState } from 'react'
import { ModalShell } from '../common/ModalShell.jsx'
import { Btn, MLabel, MRow, MTitle } from '../common/Primitives.jsx'
import { calculateGpa, reviewSummary, weekStart } from '../../utils/roadmap.js'
import { focusStats } from '../../utils/lockin.js'
import { uid } from '../../utils/date.js'
import { getStreaks } from '../../utils/helpers.js'

const INPUT = 'w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-xs text-zinc-200 outline-none focus:border-accent'

export function RoadmapModal({ state, onClose, onSaveGrade, onSaveReview }) {
  const [tab, setTab] = useState('review')
  const [wins, setWins] = useState((state.weeklyReviews?.[weekStart()]?.wins || []).join('\n'))
  const [nextWeek, setNextWeek] = useState(state.weeklyReviews?.[weekStart()]?.nextWeek || '')
  const [classId, setClassId] = useState(state.classes[0]?.id || '')
  const [assessment, setAssessment] = useState('')
  const [score, setScore] = useState('')
  const [maxScore, setMaxScore] = useState('100')
  const summary = useMemo(() => reviewSummary(state), [state])
  const gpa = useMemo(() => calculateGpa(state.grades, state.classes), [state.grades, state.classes])
  const focus = useMemo(() => focusStats(state.pomodoroSessions, state.tasks, state.classes), [state.pomodoroSessions, state.tasks, state.classes])
  const peak = Math.max(1, ...focus.byDay.map((d) => d.minutes))
  const hrs = (m) => `${(m / 60).toFixed(1)}h`
  const streaks = useMemo(() => state.habits.map((habit) => ({ ...habit, ...getStreaks(habit.id, state.history, habit.startDate) })).filter((habit) => habit.best > 0), [state.habits, state.history])
  const saveReview = () => { onSaveReview({ wins: wins.split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 3), nextWeek }); onClose() }
  const saveGrade = () => {
    if (!classId || !assessment || !score) return
    onSaveGrade({ id: uid(), classId, assessment, score: Number(score), maxScore: Number(maxScore) || 100, weight: 1 })
    setAssessment(''); setScore('')
  }
  return (
    <ModalShell onClose={onClose} width={620}>
      <MTitle>PRODUCTIVITY REVIEW</MTitle>
      <div className="flex gap-2 mb-5" role="tablist">
        {['review', 'grades', 'focus'].map((key) => <button key={key} onClick={() => setTab(key)} role="tab" aria-selected={tab === key} className={`px-3 py-2 rounded-lg text-[11px] font-bold ${tab === key ? 'bg-accent text-zinc-950' : 'bg-zinc-800 text-zinc-300'}`}>{key.toUpperCase()}</button>)}
      </div>
      {tab === 'review' && <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3"><div className="bg-zinc-900 rounded-lg p-3"><p className="text-zinc-400 text-[10px]">COMPLETED TASKS</p><b className="text-2xl">{summary.completedTasks}</b></div><div className="bg-zinc-900 rounded-lg p-3"><p className="text-zinc-400 text-[10px]">GOAL CHECK-INS</p><b className="text-2xl">{summary.completedGoals}</b></div></div>
        {streaks.length > 0 && <div className="bg-zinc-900 rounded-lg p-3"><p className="text-zinc-400 text-[10px] mb-2">STREAK HEALTH</p>{streaks.slice(0, 5).map((habit) => <p key={habit.id} className="text-xs mb-1"><span className={habit.current ? 'text-emerald-300' : 'text-red-300'}>{habit.current ? '●' : '○'} {habit.name}</span><span className="float-right text-zinc-400">{habit.current ? `${habit.current} day streak` : 'broken'} · best {habit.best}</span></p>)}</div>}
        <MLabel htmlFor="wins">TOP THREE WINS (ONE PER LINE)</MLabel><textarea id="wins" value={wins} onChange={(e) => setWins(e.target.value)} className={`${INPUT} min-h-20`} />
        <MLabel htmlFor="next-week">NEXT-WEEK PLAN</MLabel><textarea id="next-week" value={nextWeek} onChange={(e) => setNextWeek(e.target.value)} className={`${INPUT} min-h-20`} />
        <MRow><Btn onClick={saveReview}>SAVE REVIEW</Btn></MRow>
      </div>}
      {tab === 'grades' && <div className="space-y-3">
        <p className="text-zinc-300">Current GPA: <strong className="text-accent">{gpa.value.toFixed(2)}</strong></p>
        <select value={classId} onChange={(e) => setClassId(e.target.value)} className={INPUT}><option value="">Choose class</option>{state.classes.map((c) => <option key={c.id} value={c.id}>{c.code ? `${c.code} - ` : ''}{c.name}</option>)}</select>
        <input value={assessment} onChange={(e) => setAssessment(e.target.value)} placeholder="Assessment name" className={INPUT} /><div className="flex gap-2"><input type="number" value={score} onChange={(e) => setScore(e.target.value)} placeholder="Score" className={INPUT} /><input type="number" value={maxScore} onChange={(e) => setMaxScore(e.target.value)} placeholder="Out of" className={INPUT} /></div>
        <MRow><Btn onClick={saveGrade} disabled={!classId || !assessment || !score}>ADD GRADE</Btn></MRow>
        {gpa.byClass.filter((x) => x.percent > 0).map((x) => <p key={x.classId} className="text-xs text-zinc-300">{x.name}: {(x.percent * 100).toFixed(0)}% ({x.points.toFixed(1)})</p>)}
      </div>}
      {tab === 'focus' && <div className="space-y-4">
        <div className="bg-zinc-900 rounded-lg p-3"><p className="text-zinc-400 text-[10px]">FOCUS TIME THIS WEEK</p><b className="text-2xl">{hrs(focus.total)}</b></div>
        <div className="flex items-end gap-2 h-28" aria-label="Focus time per day">
          {focus.byDay.map((d) => <div key={d.date} className="flex-1 flex flex-col items-center gap-1 h-full justify-end">
            <span className="text-[10px] text-zinc-400">{d.minutes ? hrs(d.minutes) : ''}</span>
            <div className="w-full rounded bg-accent" style={{ height: `${(d.minutes / peak) * 70}%`, minHeight: d.minutes ? 4 : 1, opacity: d.minutes ? 1 : 0.15 }} />
            <span className="text-[10px] text-zinc-500">{new Date(`${d.date}T12:00:00`).toLocaleDateString('en-US', { weekday: 'short' })}</span>
          </div>)}
        </div>
        {[['BY TASK', focus.byTask], ['BY CLASS', focus.byClass]].map(([label, rows]) => rows.length > 0 && <div key={label}><p className="text-zinc-400 text-[10px] mb-2">{label}</p>{rows.slice(0, 5).map((x) => <div key={x.id} className="flex justify-between bg-zinc-900 rounded-lg px-3 py-2 text-xs mb-1"><span className="truncate">{x.name}</span><strong>{hrs(x.minutes)}</strong></div>)}</div>)}
        {!focus.total && <p className="text-zinc-500 text-xs">Start a Pomodoro, or open focus mode on a task, to see your focus time here.</p>}
      </div>}
    </ModalShell>
  )
}
