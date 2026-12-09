// Sends Web Push reminders so they arrive even when the app is closed.
// Called every 5 minutes by pg_cron (see docs/PUSH_REMINDERS.md). For each
// device subscription it loads the owner's synced state, works out what is
// due with the same rules as the app, and sends anything not sent before.

import { createClient } from 'npm:@supabase/supabase-js@2'
import webpush from 'npm:web-push@3.6.7'
import { dueReminders } from '../_shared/reminders.js'

const env = (k: string) => {
  const v = Deno.env.get(k)
  if (!v) throw new Error(`Missing secret ${k}`)
  return v
}

webpush.setVapidDetails(env('VAPID_SUBJECT'), env('VAPID_PUBLIC_KEY'), env('VAPID_PRIVATE_KEY'))
const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } })

Deno.serve(async (req) => {
  // Only the scheduler may trigger a run.
  if (req.headers.get('authorization') !== `Bearer ${env('CRON_SECRET')}`) {
    return new Response('Unauthorized', { status: 401 })
  }

  const { data: subs, error } = await db.from('push_subscriptions').select('endpoint, user_id, subscription, time_zone')
  if (error) return new Response(error.message, { status: 500 })

  const now = Date.now()
  let sent = 0
  const userIds = [...new Set(subs.map((s) => s.user_id))]
  for (const userId of userIds) {
    const [{ data: row }, { data: already }] = await Promise.all([
      db.from('user_state').select('data').eq('user_id', userId).maybeSingle(),
      db.from('sent_reminders').select('tag').eq('user_id', userId),
    ])
    if (!row?.data) continue
    const seen = new Set((already || []).map((r) => r.tag))
    const devices = subs.filter((s) => s.user_id === userId)
    const due = dueReminders(row.data, now, devices[0].time_zone || 'UTC').filter((r) => !seen.has(r.tag))

    for (const reminder of due) {
      let delivered = false
      for (const device of devices) {
        try {
          await webpush.sendNotification(device.subscription, JSON.stringify(reminder), { TTL: 3600 })
          delivered = true
        } catch (e) {
          // 404/410: the browser dropped this subscription, so stop sending to it.
          if (e?.statusCode === 404 || e?.statusCode === 410) {
            await db.from('push_subscriptions').delete().eq('endpoint', device.endpoint)
          } else {
            console.error('push failed', e?.statusCode, e?.body || e)
          }
        }
      }
      if (delivered) {
        await db.from('sent_reminders').insert({ user_id: userId, tag: reminder.tag })
        sent++
      }
    }
  }

  // Keep the dedupe table small; tags include the date, so old rows never match again.
  await db.from('sent_reminders').delete().lt('sent_at', new Date(now - 7 * 24 * 3600000).toISOString())
  return Response.json({ users: userIds.length, sent })
})
