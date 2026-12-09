// Helpers for reconciling local and cloud data when a device with existing
// data signs into an account that also has data. mergeStates backs the
// "combine both" choice: record arrays are unioned by id, keyed objects
// (journal/history/reviews) are merged by key, and counters take the larger.

const unionById = (a = [], b = []) => {
  const map = new Map()
  for (const item of [...a, ...b]) {
    if (item && item.id != null) map.set(item.id, { ...map.get(item.id), ...item })
  }
  return [...map.values()]
}

const mergeByKey = (a = {}, b = {}) => ({ ...a, ...b })

export function mergeStates(local, cloud) {
  if (!cloud) return local
  if (!local) return cloud
  return {
    ...local,
    ...cloud,
    habits: unionById(local.habits, cloud.habits),
    tasks: unionById(local.tasks, cloud.tasks),
    classes: unionById(local.classes, cloud.classes),
    grades: unionById(local.grades, cloud.grades),
    semesters: unionById(local.semesters, cloud.semesters),
    pomodoroSessions: unionById(local.pomodoroSessions, cloud.pomodoroSessions),
    journal: mergeByKey(local.journal, cloud.journal),
    history: mergeByKey(local.history, cloud.history),
    weeklyReviews: mergeByKey(local.weeklyReviews, cloud.weeklyReviews),
    dailyTop3: mergeByKey(local.dailyTop3, cloud.dailyTop3),
    xp: Math.max(local.xp || 0, cloud.xp || 0),
    level: Math.max(local.level || 1, cloud.level || 1),
    userName: local.userName || cloud.userName || '',
    onboarded: local.onboarded !== false || cloud.onboarded !== false,
  }
}

const same = (a, b) => stableStringify(a) === stableStringify(b)
const isPlain = (v) => v && typeof v === 'object' && !Array.isArray(v)
const isIdList = (v) => Array.isArray(v) && v.every((x) => isPlain(x) && x.id != null)

// Merge keyed entries (object keys, or ids in a list) against the common base.
// A side that deleted an entry it had not otherwise changed wins over the other
// side keeping it untouched; an edit on one side wins over a delete on the other.
function mergeEntries(baseMap, localMap, remoteMap, order) {
  const out = []
  for (const key of order) {
    const inB = baseMap.has(key), inL = localMap.has(key), inR = remoteMap.has(key)
    const b = baseMap.get(key), l = localMap.get(key), r = remoteMap.get(key)
    if (inB && !inL && (!inR || same(r, b))) continue // deleted here
    if (inB && !inR && (!inL || same(l, b))) continue // deleted on the other device
    if (!inL) { out.push([key, r]); continue }
    if (!inR) { out.push([key, l]); continue }
    out.push([key, merge3(b, l, r)])
  }
  return out
}

/**
 * Three-way merge of two edited copies of the state against the copy both
 * started from (the last synced state). Changes and deletions from both
 * devices survive; where both changed the same field, this device wins.
 */
export function merge3(base, local, remote) {
  if (same(local, remote)) return local
  if (base !== undefined && same(local, base)) return remote
  if (base !== undefined && same(remote, base)) return local
  if (isPlain(local) && isPlain(remote)) {
    const b = isPlain(base) ? base : {}
    const order = [...new Set([...Object.keys(local), ...Object.keys(remote), ...Object.keys(b)])]
    const entries = mergeEntries(new Map(Object.entries(b)), new Map(Object.entries(local)), new Map(Object.entries(remote)), order)
    return Object.fromEntries(entries)
  }
  if (isIdList(local) && isIdList(remote)) {
    const byId = (list) => new Map(list.map((x) => [x.id, x]))
    const b = isIdList(base) ? base : []
    const order = [...new Set([...local, ...remote, ...b].map((x) => x.id))]
    return mergeEntries(byId(b), byId(local), byId(remote), order).map(([, v]) => v)
  }
  return local
}

/**
 * One pull-merge-push round. fetch() returns { data, updatedAt }; push(state,
 * expectedUpdatedAt) returns false when another device wrote first, and the
 * round then re-reads and re-merges (up to 3 tries). Returns the state that is
 * now in the cloud, or null when nothing changed on either side.
 */
export async function syncRound({ local, baseJson, fetch, push, normalize = (s) => s }) {
  const localJson = stableStringify(local)
  for (let attempt = 0; attempt < 3; attempt++) {
    const { data: raw, updatedAt } = await fetch()
    const cloud = raw ? normalize(raw) : null
    const cloudJson = cloud ? stableStringify(cloud) : null
    const localChanged = localJson !== baseJson
    const remoteChanged = cloudJson !== null && cloudJson !== baseJson
    if (!localChanged && !remoteChanged) return null
    const base = baseJson ? JSON.parse(baseJson) : undefined
    const next = remoteChanged ? (localChanged ? normalize(merge3(base, local, cloud)) : cloud) : local
    if (stableStringify(next) === cloudJson || (await push(next, updatedAt))) return next
  }
  throw new Error('Sync gave up after 3 conflicting writes')
}

/** True when a state carries no user-created content worth preserving. */
export function isEmptyState(s) {
  if (!s) return true
  const arrays = ['habits', 'tasks', 'classes', 'grades', 'pomodoroSessions']
  const objects = ['journal', 'history', 'weeklyReviews']
  const hasArray = arrays.some((k) => Array.isArray(s[k]) && s[k].length > 0)
  const hasObject = objects.some((k) => s[k] && Object.keys(s[k]).length > 0)
  return !hasArray && !hasObject && !s.userName
}

/**
 * JSON with object keys sorted, so two equal states always produce the same
 * string. Postgres jsonb reorders keys, which made a plain JSON.stringify
 * comparison report a cloud copy as different from an identical local one.
 */
export function stableStringify(value) {
  return JSON.stringify(value, (_key, v) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.keys(v).sort().reduce((acc, k) => { acc[k] = v[k]; return acc }, {})
      : v,
  )
}

/** Short fingerprint of a state, for remembering what was last synced. */
export function stateFingerprint(state) {
  const str = stableStringify(state)
  let h = 0x811c9dc5 // FNV-1a
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return `${str.length}:${(h >>> 0).toString(36)}`
}

/**
 * Decide what to do when a signed-in device first talks to the cloud. Both
 * states must already be normalized. meta is { userId, fingerprint } from the
 * device's last successful sync, or null.
 *   seed  – account has no cloud row yet: upload this device
 *   adopt – take the cloud copy (nothing local worth keeping, or no local edits)
 *   push  – cloud is unchanged since the last sync: upload this device's edits
 *   merge – same account, both sides changed since the last sync: combine
 *   ask   – this device's data was never synced with this account: let the user choose
 */
export function reconcileAction({ local, cloud, meta, userId }) {
  if (!cloud) return 'seed'
  const localFp = stateFingerprint(local)
  if (isEmptyState(local) || localFp === stateFingerprint(cloud)) return 'adopt'
  if (meta?.userId === userId) {
    if (localFp === meta.fingerprint) return 'adopt'
    if (stateFingerprint(cloud) === meta.fingerprint) return 'push'
    return 'merge'
  }
  return 'ask'
}
