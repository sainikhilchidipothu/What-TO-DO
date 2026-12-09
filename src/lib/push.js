// Web Push subscription for reminders that arrive while the app is closed.
// Needs a signed-in account (reminders are worked out from the synced state)
// and VITE_VAPID_PUBLIC_KEY at build time. See docs/PUSH_REMINDERS.md.

import { supabase } from './supabase.js'

const VAPID_PUBLIC_KEY = import.meta.env.VITE_VAPID_PUBLIC_KEY

export const pushSupported = () =>
  Boolean(VAPID_PUBLIC_KEY && supabase && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window)

const keyBytes = (base64) => {
  const padded = (base64 + '='.repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/')
  return Uint8Array.from(atob(padded), (c) => c.charCodeAt(0))
}

const currentSubscription = async () => (await navigator.serviceWorker.ready).pushManager.getSubscription()

export async function isPushEnabled() {
  return pushSupported() && Notification.permission === 'granted' && Boolean(await currentSubscription())
}

/** Asks for permission if needed, subscribes this device and saves it for the user. Throws with a readable message. */
export async function enablePush(userId) {
  if ((await Notification.requestPermission()) !== 'granted') {
    throw new Error('Notifications are blocked for this site. Allow them in your browser settings, then try again.')
  }
  const reg = await navigator.serviceWorker.ready
  const sub = (await reg.pushManager.getSubscription()) ||
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID_PUBLIC_KEY) }))
  const json = sub.toJSON()
  const { error } = await supabase.from('push_subscriptions').upsert({
    endpoint: json.endpoint,
    user_id: userId,
    subscription: json,
    time_zone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
  }, { onConflict: 'endpoint' })
  if (error) throw error
}

export async function disablePush() {
  const sub = await currentSubscription()
  if (!sub) return
  await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint)
  await sub.unsubscribe()
}
