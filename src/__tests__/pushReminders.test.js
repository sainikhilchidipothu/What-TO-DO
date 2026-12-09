import { describe, it, expect } from 'vitest'
import { dueReminders, zonedToEpoch } from '../../supabase/functions/_shared/reminders.js'

const NY = 'America/New_York'
const at = (local) => zonedToEpoch(local, NY)

describe('zonedToEpoch', () => {
  it('converts New York wall time across DST', () => {
    expect(new Date(at('2026-12-09T09:00')).toISOString()).toBe('2026-12-09T14:00:00.000Z')
    expect(new Date(at('2026-07-01T09:00')).toISOString()).toBe('2026-07-01T13:00:00.000Z')
  })
})

describe('dueReminders', () => {
  const tags = (state, local) => dueReminders(state, at(local), NY).map((r) => r.tag)

  it('reminds about tasks due within 24 hours and overdue ones, once each', () => {
    const state = { tasks: [
      { id: 'a', name: 'Essay', due: '2026-12-09T23:00', done: false },
      { id: 'b', name: 'Lab', due: '2026-12-09T08:00', done: false },
      { id: 'c', name: 'Done', due: '2026-12-09T23:00', done: true },
      { id: 'd', name: 'Next week', due: '2026-12-16T09:00', done: false },
      { id: 'e', name: 'Ancient', due: '2026-11-01T09:00', done: false },
    ] }
    expect(tags(state, '2026-12-09T10:00')).toEqual(['task:a:2026-12-09:24h', 'task:b:2026-12-09:overdue'])
  })

  it('handles recurring tasks per occurrence', () => {
    const state = { tasks: [{ id: 'r', name: 'Gym', due: '2026-12-01T18:00', recurring: { frequency: 'daily' }, recurringDone: { '2026-12-09': true } }] }
    expect(tags(state, '2026-12-09T19:00')).toEqual(['task:r:2026-12-10:24h'])
  })

  it('reminds 10 minutes before class on class days only', () => {
    const state = { classes: [{ id: 'm', name: 'Math', time: '10:00', days: [3] }] } // Wednesday
    expect(tags(state, '2026-12-09T09:55')).toEqual(['class:m:2026-12-09'])
    expect(tags(state, '2026-12-09T09:40')).toEqual([])
    expect(tags(state, '2026-12-10T09:55')).toEqual([])
  })

  it('sends the wrap-up nudge after 8pm until the review is done', () => {
    const state = { tasks: [{ id: 'a', name: 'Essay', due: '2026-12-09T12:00', done: false }] }
    expect(tags(state, '2026-12-09T20:05')).toContain('shutdown:2026-12-09')
    expect(tags({ ...state, lastShutdown: '2026-12-09' }, '2026-12-09T20:05')).not.toContain('shutdown:2026-12-09')
  })
})
