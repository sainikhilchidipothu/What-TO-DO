# Push reminders (app closed)

The app already shows reminders while it is open in a tab. This adds reminders
that arrive when the app is closed or the phone is locked: tasks due within 24
hours, overdue tasks, classes starting in 10 minutes, and the 8pm wrap-up.

It needs account sync set up first ([SUPABASE_SETUP.md](SUPABASE_SETUP.md)),
because the server works out reminders from your synced data. A scheduled
Supabase Edge Function checks every 5 minutes and sends Web Push messages.

Allow about 15 minutes. Everything fits in the Supabase free tier.

## 1. Make a key pair

On your computer:

```bash
npx web-push generate-vapid-keys
```

Keep the output. The public key goes to the app, the private key stays on the
server and must never be committed.

## 2. Create the tables

Supabase dashboard, **SQL Editor**: paste the contents of
[`supabase/push.sql`](../supabase/push.sql) and run it.

## 3. Deploy the function

Install the Supabase CLI (`brew install supabase/tap/supabase`), then from the
project folder:

```bash
supabase login
supabase link --project-ref YOUR-PROJECT-REF

supabase secrets set \
  VAPID_PUBLIC_KEY=your-public-key \
  VAPID_PRIVATE_KEY=your-private-key \
  VAPID_SUBJECT=mailto:you@example.com \
  CRON_SECRET=$(openssl rand -hex 24)

supabase functions deploy send-reminders --no-verify-jwt
```

`--no-verify-jwt` is needed because the scheduler calls the function with
`CRON_SECRET`, not a user login. Note the secret you generated; step 4 needs it
(`supabase secrets list` shows only a hash, so copy it before running the command
or set it to a value you choose).

## 4. Run it every 5 minutes

**Database → Extensions**: enable `pg_cron` and `pg_net`. Then in the SQL Editor,
with your project ref and the same `CRON_SECRET`:

```sql
select cron.schedule(
  'send-reminders',
  '*/5 * * * *',
  $$
  select net.http_post(
    url := 'https://YOUR-PROJECT-REF.supabase.co/functions/v1/send-reminders',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer YOUR-CRON-SECRET'
    ),
    body := '{}'::jsonb
  );
  $$
);
```

To stop it later: `select cron.unschedule('send-reminders');`

## 5. Give the app the public key

Add `VITE_VAPID_PUBLIC_KEY` (the public key from step 1) to `.env.local` for
local development and to **Vercel → Settings → Environment Variables**, then
redeploy.

## 6. Turn it on

Sign in, open the account menu (your avatar), and switch on **Reminders when the
app is closed**. Do this on every device that should get reminders. On iPhone,
add the app to your home screen first; iOS only allows push for installed web
apps.

## Checking it works

- **Edge Functions → send-reminders → Logs** shows each run and how many
  reminders went out.
- Make a task due in a few minutes, close the app, and wait for the next
  5-minute run.
- Each reminder is sent once. An open tab and a push for the same reminder use
  the same tag, so the second one replaces the first instead of doubling up.
- Reminders use the time zone of the device that turned push on.
- Overdue reminders only cover the last 2 days, so turning push on does not
  send a backlog of old tasks.
