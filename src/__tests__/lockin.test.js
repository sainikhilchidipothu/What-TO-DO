import { describe, it, expect } from 'vitest'
import { topThreeComplete, topThreeStreak, unfinishedToday, moveToTomorrow, focusStats } from '../utils/lockin.js'

const task = (id, extra = {}) => ({ id, name: id, due: '2026-12-09T17:00', done: false, ...extra })

describe('daily top three', () => {
  it('needs every picked task done', () => {
    const tasks = [task('a', { done: true }), task('b')]
    expect(topThreeComplete({ '2026-12-09': ['a', 'b'] }, tasks, '2026-12-09')).toBe(false)
    expect(topThreeComplete({ '2026-12-09': ['a'] }, tasks, '2026-12-09')).toBe(true)
    expect(topThreeComplete({}, tasks, '2026-12-09')).toBe(false)
  })

  it('does not credit a day for a task finished later', () => {
    const tasks = [task('a', { done: true, doneAt: '2026-12-10' })]
    expect(topThreeComplete({ '2026-12-09': ['a'] }, tasks, '2026-12-09')).toBe(false)
  })

  it('uses per-day completion for recurring tasks', () => {
    const tasks = [task('r', { recurring: { frequency: 'daily' }, recurringDone: { '2026-12-08': true } })]
    expect(topThreeComplete({ '2026-12-08': ['r'], '2026-12-09': ['r'] }, tasks, '2026-12-08')).toBe(true)
    expect(topThreeComplete({ '2026-12-08': ['r'], '2026-12-09': ['r'] }, tasks, '2026-12-09')).toBe(false)
  })

  it('keeps the streak alive while today is in progress', () => {
    const tasks = [task('a', { done: true, doneAt: '2026-12-07' }), task('b', { done: true, doneAt: '2026-12-08' }), task('c')]
    const picks = { '2026-12-07': ['a'], '2026-12-08': ['b'], '2026-12-09': ['c'] }
    expect(topThreeStreak(picks, tasks, '2026-12-09')).toBe(2)
    expect(topThreeStreak(picks, [...tasks.slice(0, 2), task('c', { done: true, doneAt: '2026-12-09' })], '2026-12-09')).toBe(3)
    expect(topThreeStreak({ '2026-12-07': ['a'] }, tasks, '2026-12-09')).toBe(0)
  })
})

describe('end-of-day review', () => {
  it('lists open one-off tasks due today or earlier', () => {
    const tasks = [task('today'), task('old', { due: '2026-12-01T09:00' }), task('later', { due: '2026-12-12T09:00' }), task('done', { done: true }), task('rec', { recurring: { frequency: 'daily' } })]
    expect(unfinishedToday(tasks, '2026-12-09').map((t) => t.id)).toEqual(['today', 'old'])
  })

  it('moves to tomorrow keeping the time, across month ends', () => {
    expect(moveToTomorrow(task('a', { due: '2026-12-31T08:30' }), '2026-12-31').due).toBe('2027-01-01T08:30')
    expect(moveToTomorrow(task('a', { due: '2026-12-01T08:30' }), '2026-12-09').due).toBe('2026-12-10T08:30')
  })
})

describe('focus stats', () => {
  it('sums the week by day, task and class', () => {
    const tasks = [task('a', { classId: 'c1' })]
    const classes = [{ id: 'c1', name: 'Calculus', code: 'MATH 101' }]
    const sessions = [
      { startedAt: '2026-12-07T10:00:00', minutes: 25, taskId: 'a', classId: 'c1' },
      { startedAt: '2026-12-09T10:00:00', minutes: 50, taskId: 'a', classId: 'c1' },
      { startedAt: '2026-12-09T11:00:00', minutes: 25 },
      { startedAt: '2026-12-14T10:00:00', minutes: 99 },
    ]
    const s = focusStats(sessions, tasks, classes, '2026-12-07')
    expect(s.total).toBe(100)
    expect(s.byDay.map((d) => d.minutes)).toEqual([25, 0, 75, 0, 0, 0, 0])
    expect(s.byTask).toEqual([{ id: 'a', name: 'a', minutes: 75 }])
    expect(s.byClass).toEqual([{ id: 'c1', name: 'MATH 101', minutes: 75 }])
  })
})
