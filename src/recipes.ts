// Recipes: general caregiver reference (public, no patient data). Gentle, conservative guidance only.
export type Exercise = { name: string; how: string; reps: string; tip?: string };
export type Meal = { name: string; prep: string };
export type MealGroup = { title: string; items: Meal[] };
export type RecipeSection = { id: "exercise" | "meals"; tab: string; title: string; intro: string; note: string };

export const RECIPE_SECTIONS: RecipeSection[] = [
  { id: "exercise", tab: "Gentle Exercises", title: "Gentle exercises for a bedridden patient",
    intro: "Small, slow movements help comfort, circulation and breathing. Do them together, when Aunt Jodi is rested, once or twice a day. She can move on her own, or you can gently guide each move while supporting the joint.",
    note: "Stop right away if anything causes pain, dizziness, or shortness of breath, and follow Aunt Jodi's hospice/care team guidance. Ask her nurse which moves are right for her." },
  { id: "meals", tab: "Heart-Healthy & Low-Glycemic", title: "Heart-Healthy & Low-Glycemic Meals & Snacks",
    intro: "Every idea here is both heart-healthy and low-glycemic, made from everyday pantry staples: oats, eggs, plain yogurt, cottage cheese, chicken, beans and lentils, canned tuna, frozen vegetables and berries, apples, peanut butter, olive oil, garlic and herbs, and small portions of brown rice or whole-wheat bread. No added salt, nothing pricey or hard to find, and everything can be made soft in small bites. A new menu comes up each day.",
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

export const MEALS: MealGroup[] = [
  { title: "Breakfast", items: [
    { name: "Cinnamon oatmeal with berries", prep: "Cook ½ cup old-fashioned oats in water or milk until soft, no salt. Stir in a handful of thawed frozen berries, mashed, and a pinch of cinnamon. No sugar." },
    { name: "Soft spinach egg scramble", prep: "Soft-scramble 2 eggs in 1 tsp olive oil with a spoon of thawed, chopped frozen spinach. Season with pepper and garlic powder, no salt." },
    { name: "Plain yogurt berry bowl", prep: "Plain unsweetened Greek or regular yogurt with mashed thawed berries and a pinch of cinnamon." },
    { name: "Cottage cheese & soft apple", prep: "Low-sodium cottage cheese with a peeled apple, grated or cooked soft, and a pinch of cinnamon." },
    { name: "Peanut butter oatmeal", prep: "Cook ½ cup oats until soft and stir in 1 tbsp smooth peanut butter (thinned so it's not sticky) and cinnamon. No sugar." },
    { name: "Soft egg on whole-wheat toast", prep: "A soft scrambled or poached egg on a thin slice of 100% whole-wheat bread, softened under the egg or with a little milk. Side of mashed berries." },
    { name: "Baked oatmeal squares", prep: "Mix 2 cups oats, 2 eggs, 1½ cups milk, 1 cup mashed berries and cinnamon. Bake in an oiled pan at 350°F for about 25 minutes. Cut in soft squares; keeps 4 days in the fridge." },
  ] },
  { title: "Lunch & Dinner", items: [
    { name: "Mashed tuna & white bean salad", prep: "Canned tuna in water, drained, mashed with rinsed canned white beans, 1 tsp olive oil, lemon or vinegar, garlic and herbs. Mash smooth for an easier texture." },
    { name: "Chicken & vegetable soup", prep: "Simmer diced chicken with frozen mixed vegetables, garlic and herbs in water or no-salt-added broth until everything is very tender." },
    { name: "Lentil & tomato stew", prep: "Simmer dried lentils with no-salt-added canned tomatoes, onion, garlic and a handful of frozen spinach until soft, about 30 minutes." },
    { name: "Herb chicken, green beans & a little brown rice", prep: "Bake or simmer chicken with olive oil, garlic and herbs until it shreds easily. Serve with frozen green beans cooked soft and ⅓ cup brown rice." },
    { name: "Veggie omelet", prep: "2 eggs folded around thawed frozen peppers, onions or spinach cooked soft in olive oil. Pepper and herbs, no salt." },
    { name: "Tuna & oat patties with soft broccoli", prep: "Mix canned tuna, 1 egg, ¼ cup oats, garlic and herbs. Shape small patties and cook gently in olive oil. Serve with frozen broccoli steamed very soft." },
    { name: "Chicken & white bean chili", prep: "Shredded chicken, rinsed canned white beans, no-salt-added canned tomatoes, onion, garlic and a little cumin, simmered until thick and soft." },
    { name: "Chicken, broccoli & brown rice skillet", prep: "Diced chicken and frozen broccoli cooked in olive oil with garlic, a splash of water, and ⅓ cup cooked brown rice per serving. Cook until tender." },
    { name: "Bean & vegetable soup", prep: "Rinsed canned beans, frozen mixed vegetables and no-salt-added canned tomatoes with garlic and Italian herbs. Simmer, then mash some of the beans to thicken." },
    { name: "Black bean & egg bowl", prep: "Warm rinsed canned black beans, lightly mashed, topped with a soft scrambled egg and a spoon of plain yogurt. Pepper and cumin." },
  ] },
  { title: "Snacks", items: [
    { name: "Apple & peanut butter", prep: "A peeled apple, cooked soft or sliced very thin, with 1 tbsp smooth peanut butter spread thin." },
    { name: "Yogurt & cinnamon", prep: "Plain unsweetened yogurt with a pinch of cinnamon and a few mashed berries." },
    { name: "Hard-boiled egg", prep: "Chopped or mashed hard-boiled egg with pepper. Make a few ahead; keeps up to a week in the fridge." },
    { name: "Cottage cheese & berries", prep: "Low-sodium cottage cheese with thawed frozen berries." },
    { name: "Garlic white bean dip & soft carrots", prep: "Blend rinsed white beans with olive oil, garlic and lemon until smooth. Serve with frozen carrots steamed very soft." },
    { name: "Mini overnight oats", prep: "¼ cup oats soaked overnight in milk with mashed berries and cinnamon." },
    { name: "Peanut butter toast fingers", prep: "Half a slice of whole-wheat bread, crusts off, with a thin layer of smooth peanut butter, cut in small fingers." },
  ] },
];

/** Today's menu: one breakfast, one lunch/dinner and one snack, advancing every local day. */
export function todaysMenu(day: number) {
  return MEALS.map((g, i) => ({ title: g.title, item: g.items[(day + i * 3) % g.items.length] }));
}

export const MEAL_TIPS = [
  "Flavor with herbs, garlic, onion, lemon and pepper instead of salt.",
  "Pick \"no salt added\" canned foods. Rinse canned beans, and buy tuna packed in water.",
  "Cook with olive oil. Skip processed meats like deli meat, bacon and hot dogs.",
  "Keep brown rice and bread to small portions, and pair any carb (oats, fruit, rice, beans) with protein.",
  "Skip white bread, sugary cereals, juice, soda and sweets. Choose water or unsweetened drinks.",
  "Frozen vegetables and berries are just as good as fresh, cost less, and cook up soft.",
  "Keep textures soft and bites small. Thin peanut butter so it isn't sticky. No whole nuts, popcorn or hard raw vegetables.",
];
