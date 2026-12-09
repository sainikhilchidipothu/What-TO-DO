import { describe, it, expect } from 'vitest'
import { merge3 } from '../utils/mergeState.js'

const base = { userName: 'Sai', xp: 10, tasks: [{ id: 'a', name: 'A', done: false }, { id: 'b', name: 'B', done: false }], journal: { '2026-12-01': { text: 'hi' } } }

describe('merge3', () => {
  it('keeps edits from both devices', () => {
    const local = { ...base, tasks: [{ id: 'a', name: 'A', done: true }, base.tasks[1]] }
    const remote = { ...base, tasks: [...base.tasks, { id: 'c', name: 'C', done: false }] }
    expect(merge3(base, local, remote).tasks).toEqual([{ id: 'a', name: 'A', done: true }, base.tasks[1], { id: 'c', name: 'C', done: false }])
  })

  it('does not bring back a task deleted on either device', () => {
    const local = { ...base, tasks: [base.tasks[0]] }
    const remote = { ...base, xp: 20 }
    expect(merge3(base, local, remote)).toEqual({ ...base, xp: 20, tasks: [base.tasks[0]] })
    expect(merge3(base, remote, local).tasks).toEqual([base.tasks[0]])
  })

  it('keeps a task edited on one device even if the other deleted it', () => {
    const local = { ...base, tasks: [base.tasks[0], { id: 'b', name: 'B renamed', done: false }] }
    const remote = { ...base, tasks: [base.tasks[0]] }
    expect(merge3(base, local, remote).tasks.map((t) => t.name)).toEqual(['A', 'B renamed'])
  })

  it('merges different fields of the same task', () => {
    const local = { ...base, tasks: [{ id: 'a', name: 'A2', done: false }, base.tasks[1]] }
    const remote = { ...base, tasks: [{ id: 'a', name: 'A', done: true }, base.tasks[1]] }
    expect(merge3(base, local, remote).tasks[0]).toEqual({ id: 'a', name: 'A2', done: true })
  })

  it('handles keyed objects and lets this device win a true conflict', () => {
    const local = { ...base, journal: { '2026-12-01': { text: 'mine' } } }
    const remote = { ...base, journal: { '2026-12-01': { text: 'theirs' }, '2026-12-02': { text: 'new' } } }
    expect(merge3(base, local, remote).journal).toEqual({ '2026-12-01': { text: 'mine' }, '2026-12-02': { text: 'new' } })
  })

  it('falls back to a two-way union when there is no base', () => {
    const local = { tasks: [{ id: 'a', name: 'A' }] }
    const remote = { tasks: [{ id: 'b', name: 'B' }] }
    expect(merge3(undefined, local, remote).tasks.map((t) => t.id)).toEqual(['a', 'b'])
  })
})

import { syncRound, stableStringify } from '../utils/mergeState.js'

// A fake cloud row with the same conditional-write rule as Supabase.
function fakeCloud(initial) {
  const row = { data: initial, updatedAt: 't0' }
  let n = 0
  return {
    row,
    fetch: async () => ({ data: row.data, updatedAt: row.updatedAt }),
    push: async (data, expected) => {
      if (expected !== row.updatedAt) return false
      row.data = data; row.updatedAt = `t${++n}`
      return true
    },
  }
}

describe('syncRound', () => {
  const start = { tasks: [{ id: 'a', name: 'A' }] }
  const baseJson = stableStringify(start)

  it('two devices editing at once both keep their changes', async () => {
    const cloud = fakeCloud(start)
    const phone = { tasks: [...start.tasks, { id: 'p', name: 'Phone task' }] }
    const laptop = { tasks: [...start.tasks, { id: 'l', name: 'Laptop task' }] }
    await syncRound({ local: phone, baseJson, ...cloud })
    const result = await syncRound({ local: laptop, baseJson, ...cloud })
    expect(cloud.row.data.tasks.map((t) => t.id)).toEqual(['a', 'l', 'p'])
    expect(result).toEqual(cloud.row.data)
  })

  it('retries when another device writes between the read and the write', async () => {
    const cloud = fakeCloud(start)
    let raced = false
    const push = async (data, expected) => {
      if (!raced) { raced = true; cloud.row.data = { tasks: [...start.tasks, { id: 'x', name: 'X' }] }; cloud.row.updatedAt = 'other' }
      return cloud.push(data, expected)
    }
    await syncRound({ local: { tasks: [...start.tasks, { id: 'm', name: 'Mine' }] }, baseJson, fetch: cloud.fetch, push })
    expect(cloud.row.data.tasks.map((t) => t.id)).toEqual(['a', 'm', 'x'])
  })

  it('pulls without writing when only the cloud changed, and does nothing when nothing changed', async () => {
    const cloud = fakeCloud({ tasks: [{ id: 'a', name: 'A2' }] })
    const pushSpy = async () => { throw new Error('should not push') }
    expect(await syncRound({ local: start, baseJson, fetch: cloud.fetch, push: pushSpy })).toEqual({ tasks: [{ id: 'a', name: 'A2' }] })
    expect(await syncRound({ local: start, baseJson, fetch: fakeCloud(start).fetch, push: pushSpy })).toBe(null)
  })

  it('creates the row when there is none yet', async () => {
    const cloud = fakeCloud(null); cloud.row.updatedAt = null
    await syncRound({ local: start, baseJson: null, ...cloud })
    expect(cloud.row.data).toEqual(start)
  })
})
