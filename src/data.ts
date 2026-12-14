// Content restored verbatim from the original Aunt Jodi's Caregivers app.
// Do not invent verses or care details here.

// Caregiver names, roles and phone numbers are NOT in the app bundle. They live in the
// private database and are only sent to a caregiver after they unlock with their PIN.

export type ChecklistSection = { id: string; title: string; items: string[] };

/** Shown only on day shifts (a shift that starts between 5:00 AM and 4:30 PM Chicago time). */
export const DAY_SHIFT_TRASH_ITEM = "Day shift only: take the bag out of the big trash can and put it in the blue trash can outside.";
export const DAY_ONLY_ITEMS: string[] = [DAY_SHIFT_TRASH_ITEM];
/** True when a shift that starts at this time is a day shift. */
export const isDayShiftStart = (h: number, mi: number) => { const m = h * 60 + mi; return m >= 5 * 60 && m < 16 * 60 + 30; };

export const CHECKLIST_SECTIONS: ChecklistSection[] = [
  {
    id: "daily",
    title: "Aunt Jodi's daily care",
    items: [
      "Check on Aunt Jodi regularly and make sure she is comfortable and safe.",
      "Check Aunt Jodi hourly for bowel movements and provide cleaning and care as needed.",
      "Check the moisture wick system and change it as needed.",
      "Check the water level in the oxygen humidifier bottle and refill as directed.",
      "Refill Aunt Jodi's drinking water and keep it within reach.",
      "Provide comfort medications as needed, following hospice medication orders.",
      "Assist with meals, snacks, and personal care as needed.",
    ],
  },
  {
    id: "household",
    title: "Household",
    items: [
      "Empty trash cans as needed.",
      "Empty the clean dishes from the dishwasher and put them away.",
      "Load dirty dishes into the dishwasher and run it when appropriate.",
      "Sweep and mop the kitchen floor.",
      "Sweep and mop the family room floor.",
      "Wipe down kitchen counters and other used surfaces.",
      "Dust as needed.",
      "Keep Aunt Jodi's bedroom and common areas neat and tidy.",
      "Empty all trash cans into the big trash can.",
      "Clean the microwave.",
      "Dust the ceiling fan.",
      DAY_SHIFT_TRASH_ITEM,
      "Sanitize Aunt Jodi's remote, phone and back scratcher. Lightly spray Microban, wait 30 seconds for the germs to die, then wipe dry.",
    ],
  },
  {
    id: "bath",
    title: "After the bath aide visits",
    items: [
      "Wash Aunt Jodi's bedding after the bath aide has finished.",
      "Wash Aunt Jodi's nightclothes.",
      "Make the bed with clean bedding.",
      "Put clean nightclothes within reach.",
      "Put away clean laundry.",
    ],
  },
  {
    id: "mednotes",
    title: "Medication and care notes",
    items: [
      "Administer and document medications according to the current hospice orders.",
      "Follow medication timing and dosage instructions.",
      "Document any concerns, changes in condition, or unusual behaviors.",
      "Contact hospice if you have questions or concerns about Aunt Jodi's care.",
    ],
  },
  {
    id: "evening",
    title: "Evening and overnight care",
    items: [
      "Empty the trash.",
      "Sweep and mop the floor in Aunt Jodi's room.",
      "Dust the room and nearby surfaces.",
      "Check the moisture wick system, change it as needed, and record output if required by the care plan.",
      "Check the water level in the oxygen humidifier bottle and refill as directed.",
      "Refill Aunt Jodi's drinking water.",
      "Wash Aunt Jodi's laundry if there is any.",
      "Check Aunt Jodi at least hourly for bowel movements and provide care promptly.",
      "Provide comfort medication only when needed and according to the current medication orders.",
    ],
  },
  {
    id: "medreminders",
    title: "Medication reminders",
    items: [
      "Lorazepam. Every 8 hours, only as prescribed.",
      "Hydrocodone. Every 4 hours, only as prescribed.",
      "Morphine. Follow the current written hospice order and medication log. Do not give doses early or more often than prescribed.",
    ],
  },
  {
    id: "morning",
    title: "Morning routine, 4:30 to 6:00 AM",
    items: [
      "Prepare Aunt Jodi's breakfast.",
      "Give morning medications according to the current medication orders and document them.",
      "Make sure Aunt Jodi is comfortable, her water is within reach, and her care area is tidy.",
    ],
  },
];

export const CARE_NOTES = [
  "Follow the current hospice orders, medication labels, and medication record. Do not give doses early or more often than prescribed. If an order is unclear, contact hospice.",
  "Once the tasks are done and Aunt Jodi is comfortable and safe, sit down and rest. You do not have to stay busy. Thank you.",
];

export type Inspiration = { type: "Bible" | "Affirmation" | "Quote" | "Inspiration"; text: string; ref?: string };

export const FORUM_ITEMS: Inspiration[] = [
  { type: "Bible", text: "He gives strength to the weary and increases the power of the weak.", ref: "Isaiah 40:29" },
  { type: "Bible", text: "Come to me, all you who are weary and burdened, and I will give you rest.", ref: "Matthew 11:28" },
  { type: "Bible", text: "The Lord is close to the brokenhearted and saves those who are crushed in spirit.", ref: "Psalm 34:18" },
  { type: "Bible", text: "Cast all your anxiety on him because he cares for you.", ref: "1 Peter 5:7" },
  { type: "Bible", text: "I can do all this through him who gives me strength.", ref: "Philippians 4:13" },
  { type: "Bible", text: "Be strong and courageous. Do not be afraid; do not be discouraged, for the Lord your God will be with you wherever you go.", ref: "Joshua 1:9" },
  { type: "Affirmation", text: "I can do the next small thing. I do not have to do the whole day at once." },
  { type: "Affirmation", text: "Rest is part of the care I give, including care for myself." },
  { type: "Affirmation", text: "I am allowed to ask for help. Needing help does not mean I am failing." },
  { type: "Quote", text: "You never know how strong you are until being strong is the only choice you have." },
  { type: "Quote", text: "The simple act of caring is heroic." },
  { type: "Affirmation", text: "The love I give today matters, even when the work feels ordinary." },
  // From the later GitHub version (17c5310); kept so nothing is lost.
  { type: "Inspiration", text: "You are doing holy work. Every hour you show up is a gift of love." },
];

export type Lesson = { title: string; body: string };
export type QuizQ = { q: string; options: string[]; answer: number };
export type TrainingModule = { id: string; name: string; blurb: string; lessons: Lesson[]; quiz: QuizQ[] };

// Lessons are verbatim. Quiz questions are written ONLY from the lesson text
// (the original quiz gave a random score and had no questions).
export const TRAINING: TrainingModule[] = [
  {
    id: "cpr",
    name: "Adult First Aid, CPR, and AED",
    blurb: "Check the scene, call for help, start CPR, use the AED.",
    lessons: [
      { title: "Check the scene first", body: "Make sure the room is safe for you before you move closer. Look for water, fire, oxygen tubing near a flame, and anything you could trip on. Tap Aunt Jodi and shout. If she does not respond, call for help." },
      { title: "Call for help", body: "Call 911 or have someone else call. Get the AED if one is nearby. Stay with Aunt Jodi." },
      { title: "Start CPR", body: "Place the heel of one hand on the center of the chest. Push hard and fast at least 2 inches deep at 100-120 compressions per minute. Allow full recoil. If trained, give rescue breaths after every 30 compressions." },
      { title: "Use the AED", body: "Turn the AED on and follow the voice prompts. Attach the pads as shown. Stand clear while it analyzes and delivers a shock if advised. Resume CPR immediately after." },
    ],
    quiz: [
      { q: "What do you do before you move closer?", options: ["Start compressions right away", "Make sure the room is safe for you", "Call hospice first"], answer: 1 },
      { q: "Aunt Jodi does not respond when you tap her and shout. What next?", options: ["Call for help", "Wait five minutes", "Give her water"], answer: 0 },
      { q: "How deep and how fast are chest compressions?", options: ["1 inch, 60 per minute", "At least 2 inches, 100-120 per minute", "3 inches, 200 per minute"], answer: 1 },
      { q: "If you are trained, when do you give rescue breaths?", options: ["After every 30 compressions", "After every 5 compressions", "Never"], answer: 0 },
      { q: "What do you do right after the AED delivers a shock?", options: ["Remove the pads", "Wait for the ambulance", "Resume CPR immediately"], answer: 2 },
    ],
  },
  {
    id: "fire",
    name: "Home Fire Safety and Evacuation",
    blurb: "Exits, smoke alarms and oxygen, what to do, and Aunt Jodi's plan.",
    lessons: [
      { title: "Know the exits", body: "Identify at least two ways out of every room. Keep paths clear. Never use an elevator during a fire." },
      { title: "Smoke alarms and oxygen", body: "Test smoke alarms monthly. Keep oxygen tubing away from flames, candles, and smoking materials." },
      { title: "If fire starts", body: "Get everyone out first. Call 911 from outside. If clothing catches fire, stop, drop, and roll. Close doors behind you to slow the spread." },
      { title: "Evacuation plan for Aunt Jodi", body: "Have a plan that accounts for mobility needs. Practice the route. Keep a phone and flashlight by the bed." },
    ],
    quiz: [
      { q: "How many ways out of every room should you know?", options: ["One", "At least two", "Only the front door"], answer: 1 },
      { q: "How often should smoke alarms be tested?", options: ["Monthly", "Once a year", "Only when they beep"], answer: 0 },
      { q: "Oxygen tubing must be kept away from…", options: ["Windows", "Flames, candles, and smoking materials", "The bed"], answer: 1 },
      { q: "If a fire starts, where do you call 911 from?", options: ["From the kitchen", "From outside, after getting everyone out", "From the bedroom"], answer: 1 },
      { q: "What should be kept by the bed?", options: ["A phone and flashlight", "A candle", "Nothing"], answer: 0 },
    ],
  },
];

export const QUICK_ACTIONS = ["Call us first", "Bed workout", "Vitals", "Medicines", "Meals and snacks", "Request days off", "Add signature"];

export const CHECKLIST_TOTAL = CHECKLIST_SECTIONS.reduce((n, s) => n + s.items.length, 0);
