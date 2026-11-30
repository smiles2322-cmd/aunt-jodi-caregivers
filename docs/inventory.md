# Aunt Jodi's Caregivers — content inventory (from the ORIGINAL)

## Where the original came from
- **Primary source (fullest):** Vercel deployment `dpl_EcQDMNy7ipDyDrpLxNs52QSeHkr2`
  (aunt-jodi-caregivers-h5zfetpdf-smiles2322-cmds-projects.vercel.app), the OLDEST production
  deployment of project `aunt-jodi-caregivers`, team team_ywQw26awPIMgo3OElj6AHobC. 24,512-byte single-file
  `index.html`. Saved copy: `deployments/h5zfetpdf-EcQD-oldest.html`.
- Compared against every other deployment (12 more) and GitHub main `17c5310` (`deployments/*.html`).
  All later versions are subsets of the oldest one. The only text not in the oldest is one encouragement line
  from GitHub main 17c5310 / current live: "You are doing holy work. Every hour you show up is a gift of love." (kept).
- Box search (/workspace, /home/box, /cursor/stores) for "Aunt Jodi", "aunt-jodi", "Noemi", "[redacted]",
  "Jodi", "caregiver", "hospice": no other copies (only unrelated matches).
- GitHub repo history: 2 commits only (0ccf192 README, 17c5310 stripped 53-line index.html with 1 checklist section).

## Sections / pages (original)
Home · Care · Forum · Training · Menu (bottom nav, 5 tabs)

## Caregivers (9)

Phone numbers were removed from git for privacy. They live only in the private Supabase database
(table `caregivers`, not readable by the public) and are sent only to unlocked caregivers.
| Name | Role | Phone |
|---|---|---|
| Jodi | admin | [redacted] |
| Noemi | | [redacted] |
| Tammy | | (none in original) |
| Sharon | | [redacted] |
| Sandi | | [redacted] |
| Becky | | [redacted] |
| Grace | | [redacted] |
| Bekah | | [redacted] |
| Keith | | [redacted] |
Default selected caregiver in original: Tammy. SMS target: sms:[redacted] (Jodi).

## Home (original)
- "Who is writing" caregiver pills (name · role)
- Clock card: Clock in / Clock out, last 5 records ("X clocked in at … and clocked out at …")
- Call card: "The number stays hidden in the shared view. Tap to call." — "Call <name>" tel: links (all with a phone)
- Updates card: "Write the shift, or speak it, then tap Save. You can leave and come back. The words stay in this box."
  Textarea placeholder "What happened this shift"; buttons Speak (speech recognition) and Save
- Here card: "Clock in and clock out are the record. The app will not ask for your location."
  (superseded by Tammy's Nov 30 geo-tracking requirement; see notes)
- On now: list of open clock-ins, else "No one clocked in"
- Quick actions (7): Call us first · Bed workout · Vitals · Medicines · Meals and snacks · Request days off · Add signature
  (original: Add signature → Care page; others: alert "<action> — noted for this shift.")
- On clock in/out: geolocation (8 s timeout) then sms:[redacted] body "<name> arrived|departed for Aunt Jodi at <time> (near lat, lon)" / "(location not available)"

## Care (original)
- "Sign and add initials": "Do this once. Then the checklist can be signed with one tap." Initials input, "Save signature and initials"
- "Aunt Jodi's caregiver checklist" — 7 sections, 39 items (below)
- Notes (italic, verbatim):
  - "Follow the current hospice orders, medication labels, and medication record. Do not give doses early or more often than prescribed. If an order is unclear, contact hospice."
  - "Once the tasks are done and Aunt Jodi is comfortable and safe, sit down and rest. You do not have to stay busy. Thank you."
- "Sign the checklist": date, Shift starts (time), Shift ends (time), "I vouch that I did the checklist for this shift.", button "Sign and Send"; record {initials, caregiver, date, start, end}

### 1. Aunt Jodi's daily care (7)
1. Check on Aunt Jodi regularly and make sure she is comfortable and safe.
2. Check Aunt Jodi hourly for bowel movements and provide cleaning and care as needed.
3. Empty the catheter drainage bag as needed.
4. Check the water level in the oxygen humidifier bottle and refill as directed.
5. Refill Aunt Jodi's drinking water and keep it within reach.
6. Provide comfort medications as needed, following hospice medication orders.
7. Assist with meals, snacks, and personal care as needed.
### 2. Household (8)
1. Empty trash cans as needed.
2. Empty the clean dishes from the dishwasher and put them away.
3. Load dirty dishes into the dishwasher and run it when appropriate.
4. Sweep and mop the kitchen floor.
5. Sweep and mop the family room floor.
6. Wipe down kitchen counters and other used surfaces.
7. Dust as needed.
8. Keep Aunt Jodi's bedroom and common areas neat and tidy.
### 3. After the bath aide visits (5)
1. Wash Aunt Jodi's bedding after the bath aide has finished.
2. Wash Aunt Jodi's nightclothes.
3. Make the bed with clean bedding.
4. Put clean nightclothes within reach.
5. Put away clean laundry.
### 4. Medication and care notes (4)
1. Administer and document medications according to the current hospice orders.
2. Follow medication timing and dosage instructions.
3. Document any concerns, changes in condition, or unusual behaviors.
4. Contact hospice if you have questions or concerns about Aunt Jodi's care.
### 5. Evening and overnight care (9)
1. Empty the trash.
2. Sweep and mop the floor in Aunt Jodi's room.
3. Dust the room and nearby surfaces.
4. Empty the catheter drainage bag as needed and record output if required by the care plan.
5. Check the water level in the oxygen humidifier bottle and refill as directed.
6. Refill Aunt Jodi's drinking water.
7. Wash Aunt Jodi's laundry if there is any.
8. Check Aunt Jodi at least hourly for bowel movements and provide care promptly.
9. Provide comfort medication only when needed and according to the current medication orders.
### 6. Medication reminders (3)
1. Lorazepam. Every 8 hours, only as prescribed.
2. Hydrocodone. Every 4 hours, only as prescribed.
3. Morphine. Follow the current written hospice order and medication log. Do not give doses early or more often than prescribed.
### 7. Morning routine, 4:30 to 6:00 AM (3)
1. Prepare Aunt Jodi's breakfast.
2. Give morning medications according to the current medication orders and document them.
3. Make sure Aunt Jodi is comfortable, her water is within reach, and her care area is tidy.

**Total: 7 sections, 39 items.**

## Forum — Daily inspiration (13 = 12 original + 1 from later version)
Bible (6):
1. He gives strength to the weary and increases the power of the weak. — Isaiah 40:29
2. Come to me, all you who are weary and burdened, and I will give you rest. — Matthew 11:28
3. The Lord is close to the brokenhearted and saves those who are crushed in spirit. — Psalm 34:18
4. Cast all your anxiety on him because he cares for you. — 1 Peter 5:7
5. I can do all this through him who gives me strength. — Philippians 4:13
6. Be strong and courageous. Do not be afraid; do not be discouraged, for the Lord your God will be with you wherever you go. — Joshua 1:9
Affirmation (4):
7. I can do the next small thing. I do not have to do the whole day at once.
8. Rest is part of the care I give, including care for myself.
9. I am allowed to ask for help. Needing help does not mean I am failing.
10. The love I give today matters, even when the work feels ordinary.
Quote (2):
11. You never know how strong you are until being strong is the only choice you have.
12. The simple act of caring is heroic.
Inspiration (1, from GitHub 17c5310 / current live):
13. You are doing holy work. Every hour you show up is a gift of love.

## Training — "Required Training" (2 modules, 8 lessons)
Intro: "Required for every caregiver. Lessons and quizzes stay in the app." Status: "Not started. N lessons, then a quiz. Pass with 80 percent."
### Adult First Aid, CPR, and AED (4 lessons)
1. Check the scene first — Make sure the room is safe for you before you move closer. Look for water, fire, oxygen tubing near a flame, and anything you could trip on. Tap Aunt Jodi and shout. If she does not respond, call for help.
2. Call for help — Call 911 or have someone else call. Get the AED if one is nearby. Stay with Aunt Jodi.
3. Start CPR — Place the heel of one hand on the center of the chest. Push hard and fast at least 2 inches deep at 100-120 compressions per minute. Allow full recoil. If trained, give rescue breaths after every 30 compressions.
4. Use the AED — Turn the AED on and follow the voice prompts. Attach the pads as shown. Stand clear while it analyzes and delivers a shock if advised. Resume CPR immediately after.
### Home Fire Safety and Evacuation (4 lessons)
1. Know the exits — Identify at least two ways out of every room. Keep paths clear. Never use an elevator during a fire.
2. Smoke alarms and oxygen — Test smoke alarms monthly. Keep oxygen tubing away from flames, candles, and smoking materials.
3. If fire starts — Get everyone out first. Call 911 from outside. If clothing catches fire, stop, drop, and roll. Close doors behind you to slow the spread.
4. Evacuation plan for Aunt Jodi — Have a plan that accounts for mobility needs. Practice the route. Keep a phone and flashlight by the bed.
Original quiz = random score 60–99 (no questions). Rebuild: real quiz questions written ONLY from the lesson text above.

## Menu (original)
"Aunt Jodi's Caregivers — standalone version for the care team." "All data stays on this device (localStorage). No location tracking."
Buttons: Export all data (JSON download aunt-jodi-caregivers-data.json) · Clear local data (confirm "Clear all local data?")

## Design of original
Palette linen #f4efe6, paper #fffdf9, ink #241c16, cedar #5c4033, mute #6b5e53, line #e0d6c8, accent #8b6f47; fonts Figtree + Fraunces.

## Not in any source → placeholders
- Tammy's phone number (none in original; no call link shown for Tammy).
- Aunt Jodi's home location for arrival/departure geofence: not stored anywhere (and must not be written in shared files);
  rebuild lets a caregiver tap "Set this spot as Aunt Jodi's home" on their phone (stored on-device only).
- Quick actions "Call us first", "Bed workout", "Vitals", "Medicines", "Meals and snacks", "Request days off": original had no detail; kept as shift-log taps.
