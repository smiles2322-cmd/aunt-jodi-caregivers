# Aunt Jodi's Caregivers

The care team's app for Aunt Jodi: clock in and out (with a text to Jodi), shift notes, who is on now,
call links, the full caregiver checklist with signature, daily inspiration, and required training.

- **Home**: caregiver picker (Jodi, Noemi, Tammy, Sharon, Sandi, Becky, Grace, Bekah, Keith), Clock in / Clock out,
  shift updates (type or speak), quick shift taps, On now, call links, arrival/departure tracking.
- **Care**: 7-section, 39-item checklist, initials + drawn signature, Sign and Send, signed history.
- **Forum**: animated daily inspiration (Remotion Player) + all Bible verses and encouragement.
- **Training**: Adult First Aid, CPR, and AED · Home Fire Safety and Evacuation (lessons + quiz, pass at 80%).
- **Menu**: export / clear data, home spot settings, Add to Home Screen help.

## Texts to Jodi on iPhone
Clock in/out (and arrival/departure detected against the saved home spot) opens Messages with a prefilled text to
Jodi using `sms:+12816676302&body=…` on iPhone (`?body=` elsewhere, with a fallback link). iPhone requires one tap on
Send; a web app cannot send a text silently, and iPhone only shares location while the app is open.

## Data
Everything is saved on the device (localStorage, key `ajc-state-v2`); data from the original single-file app
(`ajc-state`) is carried over automatically. There is no shared server, so "On now" reflects this device.

## Content source
All checklist items, verses, phone numbers and lessons are restored verbatim from the original app
(see `docs/inventory.md` and `legacy/original-index.html`). Edit content in `src/data.ts`.

## Develop
```
npm install
npm run dev      # local
npm run build    # generates PNG icons from public/icons/*.svg, type-checks, builds to dist/
```
Deployed on Vercel (Vite preset). Remotion is used under its free license for individuals and small teams.
