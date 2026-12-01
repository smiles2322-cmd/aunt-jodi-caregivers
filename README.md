# Aunt Jodi's Caregivers

The care team's app for Aunt Jodi: clock in and out (with a text to Jodi), shift notes, who is on now,
call links, the full caregiver checklist with signature, daily inspiration, and required training.

- **Home**: pick your name (Jodi, Noemi, Tammy, Sharon, Sandi, Becky, Grace, Bekah, Keith) and unlock with your own PIN,
  then Clock in / Clock out, shift updates (type or speak), quick shift taps, On now, call links, arrival/departure
  tracking, and a Lock / switch caregiver button. Jodi (admin) also gets the Team panel: everyone's records + PIN resets.
- **Care**: two tabs.
  - *Checklist*: 7-section, 39-item checklist, initials + drawn signature, Sign and Send, signed history (unlock with PIN).
  - *Recipes* (public reference, no PIN): Gentle exercises for a bedridden patient, Low-glycemic meal & snack ideas,
    Heart-healthy meal & snack ideas (`src/recipes.ts`). Home's "Bed workout" / "Meals and snacks" taps still log to
    the shift and then open the matching Recipes section.
- **Forum**: three topics.
  - *Daily inspiration* (public): animated daily inspiration (Remotion Player) + all 13 Bible verses and encouragements.
  - *Prayer requests* and *The app (Technical issues, Q&A, suggestions, etc.)* (care team only, after unlocking):
    posts and replies stored in the private database, always attributed to the unlocked caregiver. Jodi (admin) can
    pin her message to the top of Prayer requests and delete any post; others can delete their own.
- **Training**: Adult First Aid, CPR, and AED · Home Fire Safety and Evacuation (lessons + quiz, pass at 80%).
- **Menu**: change my PIN, export my data, lock, home spot settings, Add to Home Screen help.

## Texts to Jodi on iPhone
Clock in/out (and arrival/departure detected against the saved home spot) opens Messages with a prefilled text to
Jodi using `sms:<Jodi's number>&body=…` (the number comes from the server only after unlock) on iPhone (`?body=` elsewhere, with a fallback link). iPhone requires one tap on
Send; a web app cannot send a text silently, and iPhone only shares location while the app is open.

## Privacy and data
The app itself is public: Forum daily inspiration and Training are open for anyone. Personal records are private per caregiver.

- Data lives in a private Supabase Postgres project. Every table has row-level security forced on with no
  policies and no grants to the public roles, so tables cannot be read directly.
- The browser only talks to `/api/*` (Vercel function `api/[action].js`), which calls `SECURITY DEFINER`
  Postgres functions (`supabase/001_schema.sql`). Each function checks the session first.
- PINs (4–6 digits) are stored as bcrypt hashes (pgcrypto, salted). 5 wrong tries lock a name for 15 minutes.
- Unlocking sets an `HttpOnly; Secure; SameSite=Lax` session cookie (random token; only its SHA-256 is stored),
  valid 7 days or until Lock. POSTs also require an `X-AJC: 1` header.
- A caregiver can only read and write their own clock records, notes, checklist, signatures and training. Writes
  for anyone else are refused (403), for admin too. Jodi (admin) can read everyone's records and set temporary PINs.
- Caregiver phone numbers are not in this repo or the client bundle; they are stored in the database and returned
  only to an unlocked session.
- First run: Jodi picks her name, confirms her mobile number and creates her PIN. Then she sets a temporary PIN for
  each caregiver from the Team panel; they must choose their own PIN the first time they unlock.

Vercel env vars: `SUPABASE_URL`, `SUPABASE_ANON_KEY`.

## Content source
All checklist items, verses and lessons are restored verbatim from the original app
(see `docs/inventory.md` and `legacy/original-index.html`). Edit content in `src/data.ts`.

## Develop
```
npm install
npm run dev      # local
npm run build    # generates PNG icons from public/icons/*.svg, type-checks, builds to dist/
```
Deployed on Vercel (Vite preset). Remotion is used under its free license for individuals and small teams.

## December 2026 additions

- **Recipes** (Care → Recipes): 9 gentle bedridden exercises plus one combined *Heart-Healthy & Low-Glycemic* list built from pantry staples only. A **Today's menu** (breakfast, lunch/dinner, snack) rotates by the phone's local date; the full library is one tap away.
- **Daily inspiration** (Forum only) advances by local date (epoch-day modulo 13); all 13 can be browsed.
- **Forum topic board** (`forum_topics`): Prayer requests (Jodi's pinned message spot) and The app are built in. Unlocked caregivers create topics; Jodi pins and deletes. Migration `003`.
- **Work schedule** (`schedule`, `004`): Jodi edits it; unlocked caregivers view it. The server works out who is next (`ajc_next_up`).
- **Automatic clock in/out** (`005`): `_ajc_schedule_sync()` runs every minute from **pg_cron** (free; Vercel Hobby crons are daily only), and again on every app load. At a shift's end the caregiver is clocked out. The app opens a pre-filled group text to Jodi and the next caregiver; manual Clock Out does the same. iPhone web apps can't send texts silently, so the caregiver taps Send.
- **Medication alarms** (`med_log`, `006`; Care → Med Alarms):
  - **Shift notes and updates are the source of truth.** Saved text naming Lorazepam, Morphine or Hydrocodone is parsed server-side (`api/_medparse.js`). It uses the time written on the line, or the save time.
  - Lorazepam: next dose +8 h. Hydrocodone: Morphine next at +4 h. Morphine: Hydrocodone next at +4 h.
  - Note-sourced entries store no note text.
  - In-app chime, notification and vibration ring for the clocked-in caregiver.
  - `GET /api/med-ics?scope=next|24h` returns iPhone Calendar files with alerts 5 minutes before and at the due time. These ring even when the app is closed.
- **Google Calendar bridge** (`007`):
  - Each saved shift note (one event per caregiver per day; edits update it), shift update and med dose is written by database triggers into `public.cal_updates`. It keeps the exact caregiver-typed text, with `gcal_event_id` and `gcal_synced_at`.
  - A Grok Bot routine (Supabase + Google Calendar connectors) runs every 5 minutes. It calls `gcal_pending()`, then creates, updates or deletes the event on smiles2322@gmail.com, and calls `gcal_mark_synced(id, event_id)` (or `gcal_mark_deleted(id)`).
  - Caregivers also get a one-tap "Open in Google Calendar" link right after saving.
  - Jodi gets a private, rotatable feed at `/api/calendar-feed?token=…` (Menu → Google Calendar).
- **Handoff-only updates** (`009`):
  - The Updates box is the caregiver's running shift update. It stays visible after every Save and persists across reloads.
  - Nothing goes to Jodi or the next caregiver until clock-out (manual, or automatic at the scheduled end). Then the app opens the group text with the saved update, and the database queues a "Shift handoff" Google Calendar event containing it word for word.
  - Weekly Work schedule shifts become weekly recurring Google Calendar events (`kind='shift'`, `recurrence`).
  - Medicine doses still create events.
