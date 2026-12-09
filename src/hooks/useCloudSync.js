// Keeps localStorage (via useAppState) in step with the user's cloud row.
// localStorage is always the working copy; the cloud only engages when signed
// in. lastSyncedJson holds the state we last pushed or pulled (as key-sorted
// JSON). It is the common base for a three-way merge, so edits made on two
// devices at once are combined instead of one overwriting the other. Writes
// are conditional on the row's updated_at, so a stale device can never
// overwrite newer cloud data; it re-reads, merges and tries again.
// The device also remembers which account it last synced with, so reopening
// the app reconciles quietly; we only ask the user how to combine data when a
// device's existing data has never been synced with this account.

import { useEffect, useRef, useState, useCallback } from 'react'
import { fetchCloudState, pushCloudState } from '../lib/cloud.js'
import { merge3, mergeStates, reconcileAction, stableStringify, stateFingerprint, syncRound } from '../utils/mergeState.js'
import { normalizeState, loadSyncMeta, saveSyncMeta } from '../utils/storage.js'

const PUSH_DEBOUNCE_MS = 1500
// shortcut: polls instead of Supabase Realtime; switch to a realtime channel if 30s feels slow.
const PULL_INTERVAL_MS = 30000

export function useCloudSync({ configured, user, state, setState }) {
  const [status, setStatus] = useState('idle') // idle | syncing | synced | error
  const [conflict, setConflict] = useState(null) // { cloud } awaiting user choice
  const lastSyncedJson = useRef(null)
  const ready = useRef(false) // true once the initial reconcile has settled
  const [reconciled, setReconciled] = useState(false) // render-visible mirror of ready
  const pushTimer = useRef(null)
  const stateRef = useRef(state)
  stateRef.current = state
  const busy = useRef(false)
  const rerun = useRef(false)

  // Record that this device and the cloud now hold `synced` for this user.
  const markSynced = useCallback((userId, synced) => {
    lastSyncedJson.current = stableStringify(synced)
    saveSyncMeta(userId, stateFingerprint(synced))
  }, [])

  // Replace local state with a cloud snapshot without triggering a push back.
  const applyRemote = useCallback((userId, remote) => {
    const next = normalizeState(remote)
    markSynced(userId, next)
    setState(() => next)
  }, [setState, markSynced])

  // ── One sync round: pull, merge, push. Only one runs at a time. ──────────
  const syncNow = useCallback(async () => {
    if (!configured || !user || !ready.current || conflict) return
    if (busy.current) { rerun.current = true; return }
    busy.current = true
    try {
      const local = stateRef.current
      const next = await syncRound({
        local,
        baseJson: lastSyncedJson.current,
        fetch: () => fetchCloudState(user.id),
        push: (data, expected) => { setStatus('syncing'); return pushCloudState(user.id, data, expected) },
        normalize: normalizeState,
      })
      if (next) {
        markSynced(user.id, next)
        if (next !== local) {
          // Keep any edit made while this round was in flight (local is its base).
          setState((prev) => (prev === local ? next : normalizeState(merge3(local, prev, next))))
        }
      }
      setStatus('synced')
    } catch (e) {
      console.warn('Cloud sync failed:', e)
      setStatus('error')
    } finally {
      busy.current = false
      if (rerun.current) { rerun.current = false; syncNow() }
    }
  }, [configured, user, conflict, setState, markSynced])

  // ── Initial reconcile when a user signs in ───────────────────────────────
  useEffect(() => {
    if (!configured || !user) {
      ready.current = false
      setReconciled(false)
      lastSyncedJson.current = null
      setStatus('idle')
      return
    }
    let cancelled = false
    ready.current = false
    setReconciled(false)
    setStatus('syncing')
    ;(async () => {
      try {
        const { data: raw } = await fetchCloudState(user.id)
        if (cancelled) return
        const cloud = raw && normalizeState(raw)
        const action = reconcileAction({ local: state, cloud, meta: loadSyncMeta(), userId: user.id })
        if (action === 'ask') {
          // This device's data never synced with this account — let the user decide.
          setConflict({ cloud })
        } else {
          if (action === 'adopt') applyRemote(user.id, cloud)
          else {
            const next = action === 'merge' ? mergeStates(state, cloud) : state // seed | push
            await pushCloudState(user.id, next)
            if (cancelled) return
            if (next !== state) setState(() => next)
            markSynced(user.id, next)
          }
          ready.current = true
          setReconciled(true)
        }
        if (!cancelled) setStatus('synced')
      } catch (e) {
        if (!cancelled) {
          console.warn('Cloud sync (initial) failed:', e)
          setStatus('error')
        }
      }
    })()
    return () => { cancelled = true }
    // Reconcile is tied to the identity change, not to every edit. Keyed on the
    // user id: Supabase hands back a new user object on every token refresh,
    // which would otherwise re-run this and can pop the conflict dialog.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [configured, user?.id])

  // ── Push local edits (debounced) ─────────────────────────────────────────
  useEffect(() => {
    if (!configured || !user || !ready.current || conflict) return
    if (stableStringify(state) === lastSyncedJson.current) return
    clearTimeout(pushTimer.current)
    pushTimer.current = setTimeout(syncNow, PUSH_DEBOUNCE_MS)
    return () => clearTimeout(pushTimer.current)
  }, [state, configured, user, conflict, syncNow])

  // ── Pull edits from other devices: on focus, on return, and every 30s while visible ──
  useEffect(() => {
    if (!configured || !user) return
    const onVisible = () => { if (document.visibilityState === 'visible') syncNow() }
    const id = setInterval(onVisible, PULL_INTERVAL_MS)
    window.addEventListener('focus', syncNow)
    window.addEventListener('online', syncNow)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearInterval(id)
      window.removeEventListener('focus', syncNow)
      window.removeEventListener('online', syncNow)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [configured, user, syncNow])

  // ── Resolve the login-time conflict ──────────────────────────────────────
  const resolveConflict = useCallback(async (choice) => {
    if (!conflict || !user) return
    const resolved =
      choice === 'cloud' ? conflict.cloud
      : choice === 'merge' ? mergeStates(state, conflict.cloud)
      : state // 'local'
    setConflict(null)
    try {
      setStatus('syncing')
      if (choice !== 'cloud') await pushCloudState(user.id, resolved)
      applyRemote(user.id, resolved)
      ready.current = true
      setReconciled(true)
      setStatus('synced')
    } catch (e) {
      console.warn('Conflict resolution failed:', e)
      setStatus('error')
    }
  }, [conflict, state, user, applyRemote])

  return { status, conflict, resolveConflict, reconciled }
}
