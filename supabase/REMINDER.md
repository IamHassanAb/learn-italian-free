# Daily reminder: setting it up

One notification a day, at the time you choose, and none once you have practised that day. It is sent by your own Supabase project. Do these steps once.

**Before you start:** sync is set up and **Sync now** says "Synced" on the phone you want reminded. On iPhone and iPad (iOS 16.4 or later) the app must be added to the Home Screen.

## 1. Update the database

Download a backup (app, **Settings**). In Supabase, open **SQL Editor**, paste all of [`schema.sql`](schema.sql) and run it. It only adds things.

## 2. Make your keys

On your computer, in the project folder:

    node tools/vapid-keys.mjs

It prints three lines. They are secrets: do not save them in the repository or paste them into a chat.

## 3. Give the keys to Supabase

**Edge Functions → Secrets**: paste the three lines and save.

## 4. Add the function

1. **Edge Functions → Deploy a new function → Via Editor.**
2. Name it exactly `reminder`.
3. Replace the sample code with all of [`functions/reminder/index.ts`](functions/reminder/index.ts), then **Deploy function**.
4. In the function's settings, **turn JWT verification off** and save. The function checks every caller itself.

Check it: open `https://<your-project>.supabase.co/functions/v1/reminder` in a browser. You should see `{"publicKey":"..."}`.

## 5. Turn it on, on the phone

1. Close the app and open it again.
2. **Settings → Daily reminder**: choose the time, tap **Turn on**, then **Allow**.
3. Tap **Send a test**. Then go to the home screen, send another, and check it arrives with the app in the background.

## 6. Start the daily schedule

Only after a test has arrived. Copy [`reminder-cron.sql`](reminder-cron.sql) into the SQL Editor, replace the two `<...>` values (your project address, and what follows `CRON_SECRET=` from step 2) and run it. If a value is missing or has the wrong shape, it stops with an error and saves nothing. Do not save the filled-in copy.

A quarter of an hour later, this should show status 200:

    select status_code, content, created from net._http_response order by created desc limit 5;

## When is the next one?

**Settings → Daily reminder** says what your project will do next: today at what time, already sent, skipped because you practised, or missed. It cannot say whether the phone displayed a notification.

## Stopping it

- One phone: **Settings → Daily reminder → Turn off**.
- Everything: `select cron.unschedule('italiano-reminder');`

## If something goes wrong

| What you see | What to do |
|---|---|
| "needs the newest tables" | Run step 1 again, in the same project the app uses. |
| "Could not reach the reminder function" | Check the name is `reminder` and it is deployed (step 4). |
| "refused the request" | JWT verification is still on (step 4). |
| "The VAPID keys are not set" | Step 3: all three secrets, spelled exactly. |
| "Notifications are blocked" | Allow notifications for the app or browser in the phone's settings. |
| Test works, no daily reminder | Run the query in step 6. A 401 means the `CRON_SECRET` in step 6 differs from step 3. |

## Limits

- The reminder looks at synced activity. If you practise without a connection and nothing has synced, it may still arrive.
- It goes out on the quarter hour (:00, :15, :30, :45), so a 20:49 reminder arrives at about 21:00. The latest time you can choose is 23:45.
- It is sent within two hours of your time; if the schedule did not run in that window, that day is skipped.
- Once one has been sent, changing the time does not send another that day.
- It goes to each phone that has it turned on. Turn it on on one phone.
- A free Supabase project can be paused after a week of low activity, which stops reminders. Whether the schedule itself counts as activity is not confirmed.
- Making new keys (step 2) means every phone must turn the reminder off and on again.
