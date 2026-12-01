// Recipes: general caregiver reference (public, no patient data). Gentle, conservative guidance only.
export type Exercise = { name: string; how: string; reps: string; tip?: string };
export type Meal = { name: string; prep: string };
export type MealGroup = { title: string; items: Meal[] };
export type RecipeSection = { id: "exercise" | "lowgi" | "heart"; tab: string; title: string; intro: string; note: string };

export const RECIPE_SECTIONS: RecipeSection[] = [
  { id: "exercise", tab: "Gentle exercises", title: "Gentle exercises for a bedridden patient",
    intro: "Small, slow movements help comfort, circulation and breathing. Do them together, when Aunt Jodi is rested, once or twice a day. She can move on her own, or you can gently guide each move while supporting the joint.",
    note: "Stop right away if anything causes pain, dizziness, or shortness of breath, and follow Aunt Jodi's hospice/care team guidance. Ask her nurse which moves are right for her." },
  { id: "lowgi", tab: "Low-glycemic", title: "Low-glycemic meal & snack ideas",
    intro: "Steady-energy foods: protein and fiber with every meal, fewer sweets and white starches. Everything here can be made soft and in small portions.",
    note: "Follow any meal plan, texture or swallowing guidance from Aunt Jodi's care team. They come first." },
  { id: "heart", tab: "Heart-healthy", title: "Heart-healthy meal & snack ideas",
    intro: "Low in salt, rich in flavor. Use herbs, garlic, onion, lemon and a little olive oil instead of salt and butter.",
    note: "Follow any meal plan, fluid, texture or swallowing guidance from Aunt Jodi's care team. They come first." },
];

export const EXERCISE_BASICS = [
  "Go slowly and breathe normally. Never hold the breath.",
  "Move only as far as is comfortable. Never push past a stretch or force a joint.",
  "Support the arm or leg above and below the joint when you help.",
  "Watch her face. A frown, wince or fast breathing means stop and rest.",
  "A few gentle moves are plenty. Skip a day when she is tired or unwell.",
];

export const EXERCISES: Exercise[] = [
  { name: "Slow belly breathing", how: "Rest one hand on the belly. Breathe in gently through the nose for about 4 counts, letting the belly rise. Breathe out slowly through pursed lips for about 6 counts.", reps: "5 slow breaths", tip: "A calm way to start and finish." },
  { name: "Ankle pumps", how: "With legs resting straight, point the toes away, then slowly pull them back up toward the nose.", reps: "10 slow pumps, each foot" },
  { name: "Ankle circles", how: "Slowly draw small circles with the foot, one way and then the other.", reps: "5 circles each direction, each foot" },
  { name: "Finger flexes", how: "Open the hand and spread the fingers wide, then curl them into a soft, loose fist.", reps: "10 times, each hand" },
  { name: "Gentle wrist bends", how: "Support the forearm on the bed or a pillow. Slowly bend the wrist up, then down, then make a few small circles.", reps: "10 times, each wrist" },
  { name: "Elbow bends", how: "With the arm resting at the side, slowly bend the elbow to bring the hand toward the shoulder, then straighten.", reps: "5 to 10 times, each arm" },
  { name: "Supported shoulder rolls", how: "Lift the shoulders gently toward the ears, roll them back, then let them relax down. When helping, support under the elbow and wrist.", reps: "5 slow rolls" },
  { name: "Knee bends (heel slides), if comfortable", how: "Slowly slide one heel along the bed toward the hips so the knee bends, then slide it back. Support under the knee and heel when helping.", reps: "5 times, each leg", tip: "Skip this one if it causes any hip or knee discomfort." },
  { name: "Gentle neck turns", how: "Slowly turn the head to look toward one shoulder, back to center, then toward the other. Keep it small and smooth.", reps: "3 to 5 each side", tip: "Turns only. No rolling the head in circles." },
];

export const LOW_GI: MealGroup[] = [
  { title: "Breakfast", items: [
    { name: "Soft scrambled eggs with spinach", prep: "Whisk 2 eggs, add chopped spinach, and cook low and slow so they stay soft." },
    { name: "Greek yogurt with berries", prep: "Plain Greek yogurt, a few berries (mashed if needed) and a pinch of cinnamon. Add ground flaxseed for fiber." },
    { name: "Steel-cut or old-fashioned oatmeal", prep: "Small bowl cooked soft. Top with cinnamon and a spoon of peanut butter instead of sugar." },
    { name: "Cottage cheese & soft fruit", prep: "Cottage cheese with peaches packed in water (drained) or ripe pear slices." },
  ] },
  { title: "Lunch & dinner", items: [
    { name: "Baked salmon, mashed cauliflower, soft green beans", prep: "Bake salmon at 400°F for 12 to 15 min. Steam cauliflower until very soft and mash with a little olive oil." },
    { name: "Chicken, lentil & vegetable soup", prep: "Simmer chicken, lentils, carrots and celery until tender. Lentils add protein and fiber." },
    { name: "Crustless spinach & cheese frittata", prep: "Eggs, spinach and a little cheese baked until set. Cut in soft squares; keeps 3 days in the fridge." },
    { name: "Slow-cooker chicken with zucchini & a little brown rice", prep: "Cook chicken and zucchini until fork-tender. Serve with a small scoop of brown rice or quinoa." },
    { name: "Chicken salad lettuce cups", prep: "Shredded chicken mixed with plain Greek yogurt and diced celery, served on soft lettuce or half a whole-grain roll." },
  ] },
  { title: "Snacks", items: [
    { name: "Apple slices or unsweetened applesauce with peanut butter", prep: "Thin slices, or applesauce for an easier texture." },
    { name: "Hummus with soft veggies", prep: "Cucumber, or carrots steamed until soft." },
    { name: "Hard-boiled egg", prep: "Make a few ahead. Mash with a little avocado if easier." },
    { name: "Cheese & whole-grain crackers", prep: "A cheese stick or slice with 3 or 4 crackers." },
    { name: "Smooth nut butter on celery or soft whole-grain toast", prep: "Smooth, not chunky." },
  ] },
];

export const LOW_GI_TIPS = [
  "Pair any carb (fruit, bread, rice) with a protein or healthy fat.",
  "Choose water, unsweetened tea or milk over juice and soda.",
  "Small, regular meals and snacks keep energy steady.",
];

export const HEART: MealGroup[] = [
  { title: "Breakfast", items: [
    { name: "Oatmeal with banana & cinnamon", prep: "Cook oats with water or milk, no salt. Stir in mashed ripe banana and cinnamon." },
    { name: "Avocado toast with a soft egg", prep: "Mashed avocado on soft whole-grain toast with a soft-scrambled or poached egg. Lemon and pepper, no salt." },
    { name: "Berry yogurt smoothie", prep: "Blend berries, plain yogurt, a handful of spinach and a spoon of oats. Thicken or thin as her care team advises." },
    { name: "Yogurt parfait", prep: "Plain yogurt layered with soft fruit and a spoon of ground flaxseed." },
  ] },
  { title: "Lunch & dinner", items: [
    { name: "Lemon-dill baked cod or salmon with soft sweet potato", prep: "Bake fish with lemon, dill and a drizzle of olive oil at 400°F for 12 to 15 min. Roast or steam sweet potato until very soft." },
    { name: "Homemade low-sodium chicken vegetable soup", prep: "Use no-salt-added broth, chicken, carrots, celery and onion. Season with thyme, garlic and pepper." },
    { name: "Turkey meatballs with no-salt-added marinara", prep: "Lean ground turkey, oats and herbs, baked. Serve over soft pasta or mashed potato." },
    { name: "Mild bean & vegetable chili", prep: "Rinse no-salt-added canned beans. Simmer with tomatoes, onion and cumin until soft." },
    { name: "Herb-roasted chicken, steamed carrots & mashed potatoes", prep: "Rub chicken with rosemary, garlic and olive oil. Mash potatoes with olive oil or unsalted butter and a splash of milk." },
  ] },
  { title: "Snacks", items: [
    { name: "Fresh soft fruit", prep: "Banana, berries, melon or ripe pear." },
    { name: "Unsweetened applesauce", prep: "Sprinkle with cinnamon." },
    { name: "Plain yogurt with fruit", prep: "Low-fat plain yogurt topped with soft fruit." },
    { name: "Hummus with soft veggies", prep: "Choose a lower-sodium hummus, with cucumber or soft-cooked carrots." },
    { name: "Unsalted nut butter on soft whole-grain toast", prep: "Smooth, unsalted nut butter." },
  ] },
];

export const HEART_TIPS = [
  "Flavor with herbs, garlic, onion, lemon and pepper instead of salt.",
  "Pick \"no salt added\" or \"low sodium\" canned foods and rinse canned beans and vegetables.",
  "Cook with olive oil. Limit processed meats like deli meat, bacon and hot dogs.",
  "Check labels: lower sodium per serving is better.",
];
