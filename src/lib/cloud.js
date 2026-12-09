// Read/write the single JSON row that holds a user's whole app state.
// One row per user, keyed by auth user id, guarded by Row-Level Security.

import { supabase } from './supabase.js'

const TABLE = 'user_state'

/** Returns { data, updatedAt } for the user's row, or { data: null, updatedAt: null } if there is none. */
export async function fetchCloudState(userId) {
  const { data, error } = await supabase
    .from(TABLE)
    .select('data, updated_at')
    .eq('user_id', userId)
    .maybeSingle()
  if (error) throw error
  return { data: data?.data ?? null, updatedAt: data?.updated_at ?? null }
}

/**
 * Writes the user's full state blob.
 * expectedUpdatedAt makes the write conditional, so two devices cannot silently
 * overwrite each other: pass the updated_at you last read (null when there was
 * no row). Returns false when someone else wrote first; the caller re-reads,
 * merges and tries again. Leave it undefined for an unconditional write.
 */
export async function pushCloudState(userId, state, expectedUpdatedAt) {
  const row = { user_id: userId, data: state, updated_at: new Date().toISOString() }
  if (expectedUpdatedAt === undefined) {
    const { error } = await supabase.from(TABLE).upsert(row, { onConflict: 'user_id' })
    if (error) throw error
    return true
  }
  if (expectedUpdatedAt === null) {
    const { error } = await supabase.from(TABLE).insert(row)
    if (error?.code === '23505') return false // another device created the row first
    if (error) throw error
    return true
  }
  const { data, error } = await supabase
    .from(TABLE)
    .update(row)
    .eq('user_id', userId)
    .eq('updated_at', expectedUpdatedAt)
    .select('user_id')
  if (error) throw error
  return data.length > 0
}
