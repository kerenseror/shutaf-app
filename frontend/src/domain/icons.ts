/**
 * Pictures for the "glass over sky" design (design-glass/): an emoji for each shopping item,
 * an icon for each expense or bill, quick categories for a new expense, and shopping
 * suggestions. All guessed from the text the user typed, so nothing new is stored.
 */

const norm = (s: string) => s.trim().toLowerCase();

/** [words that may appear in the name, emoji]. First match wins, so specific words come first. */
const PRODUCTS: [string[], string][] = [
  [['נייר טואלט', 'טואלט', 'toilet paper'], '🧻'],
  [['סבון כלים', 'נוזל כלים', 'dish soap'], '🧴'],
  [['אבקת כביסה', 'ג\'ל כביסה', 'מרכך', 'כביסה', 'laundry', 'detergent'], '🧺'],
  [['ספוג', 'sponge'], '🧽'],
  [['שקיות זבל', 'שקית', 'trash bag'], '🗑️'],
  [['סבון', 'שמפו', 'soap', 'shampoo'], '🧼'],
  [['חלב', 'milk'], '🥛'],
  [['לחם', 'פיתה', 'לחמני', 'bread'], '🍞'],
  [['ביצ', 'egg'], '🥚'],
  [['גבינ', 'קוטג', 'cheese'], '🧀'],
  [['יוגורט', 'yogurt'], '🥛'],
  [['חמאה', 'butter'], '🧈'],
  [['עגבני', 'tomato'], '🍅'],
  [['מלפפון', 'cucumber'], '🥒'],
  [['תפוח אדמה', 'תפוחי אדמה', 'potato'], '🥔'],
  [['תפוח', 'apple'], '🍎'],
  [['בננ', 'banana'], '🍌'],
  [['לימון', 'lemon'], '🍋'],
  [['בצל', 'onion'], '🧅'],
  [['גזר', 'carrot'], '🥕'],
  [['קפה', 'coffee'], '☕'],
  [['תה', 'tea'], '🍵'],
  [['פסטה', 'ספגטי', 'pasta'], '🍝'],
  [['אורז', 'rice'], '🍚'],
  [['עוף', 'chicken'], '🍗'],
  [['בשר', 'meat'], '🥩'],
  [['דג', 'טונה', 'fish', 'tuna'], '🐟'],
  [['שמן', 'oil'], '🫒'],
  [['סוכר', 'sugar'], '🍬'],
  [['מלח', 'salt'], '🧂'],
  [['מים', 'water'], '💧'],
  [['בירה', 'beer'], '🍺'],
  [['יין', 'wine'], '🍷'],
  [['שוקולד', 'chocolate'], '🍫'],
  [['במבה', 'ביסלי', 'חטיף', 'snack'], '🍿'],
  [['פיצה', 'pizza'], '🍕'],
];

/** An emoji for a shopping item, or a generic bag. */
export function productEmoji(name: string): string {
  const n = norm(name);
  return PRODUCTS.find(([words]) => words.some((w) => n.includes(w)))?.[1] ?? '🛍️';
}

/** Ionicons names used for expenses and bills (a subset of @expo/vector-icons Ionicons). */
export type ExpenseIconName =
  | 'flash-outline'
  | 'water-outline'
  | 'business-outline'
  | 'flame-outline'
  | 'wifi-outline'
  | 'key-outline'
  | 'home-outline'
  | 'cart-outline'
  | 'pizza-outline'
  | 'restaurant-outline'
  | 'construct-outline'
  | 'sparkles-outline'
  | 'receipt-outline';

const EXPENSES: [string[], ExpenseIconName][] = [
  [['חשמל', 'electric'], 'flash-outline'],
  [['ארנונה', 'arnona', 'city tax'], 'business-outline'],
  [['ועד', 'building fee'], 'key-outline'],
  [['גז', 'gas'], 'flame-outline'],
  [['אינטרנט', 'wifi', 'internet', 'סלקום', 'בזק', 'פרטנר', 'הוט'], 'wifi-outline'],
  [['מים', 'water'], 'water-outline'],
  [['שכירות', 'שכר דירה', 'rent'], 'home-outline'],
  [['פיצה', 'pizza'], 'pizza-outline'],
  [['אוכל', 'מסעדה', 'משלוח', 'וולט', 'food', 'wolt', 'restaurant'], 'restaurant-outline'],
  [['סופר', 'קניי', 'קניות', 'שופרסל', 'רמי לוי', 'supermarket', 'grocer', 'shopping'], 'cart-outline'],
  [['אינסטלט', 'חשמלאי', 'תיקון', 'טכנאי', 'plumb', 'repair', 'fix'], 'construct-outline'],
  [['ניקיון', 'ניקוי', 'clean'], 'sparkles-outline'],
];

/** An icon for an expense or a fixed bill, from its description or name. */
export function expenseIcon(text: string): ExpenseIconName {
  const n = norm(text);
  return EXPENSES.find(([words]) => words.some((w) => n.includes(w)))?.[1] ?? 'receipt-outline';
}

/** Quick categories on the new-expense form: tapping one fills the description. */
export const EXPENSE_CATEGORIES: { key: string; icon: ExpenseIconName }[] = [
  { key: 'supermarket', icon: 'cart-outline' },
  { key: 'food', icon: 'restaurant-outline' },
  { key: 'electricity', icon: 'flash-outline' },
  { key: 'water', icon: 'water-outline' },
  { key: 'gas', icon: 'flame-outline' },
  { key: 'internet', icon: 'wifi-outline' },
  { key: 'repairs', icon: 'construct-outline' },
  { key: 'building', icon: 'key-outline' },
  { key: 'cleaning', icon: 'sparkles-outline' },
];

/** What a shared apartment usually runs out of (in the app's language). */
export const COMMON_PRODUCTS: Record<'he' | 'en', string[]> = {
  he: ['עגבניות', 'קפה', 'גבינה', 'פסטה', 'תפוחים', 'אורז', 'בננות', 'אבקת כביסה', 'ספוגים', 'שקיות זבל'],
  en: ['Tomatoes', 'Coffee', 'Cheese', 'Pasta', 'Apples', 'Rice', 'Bananas', 'Laundry detergent', 'Sponges', 'Trash bags'],
};

/**
 * "Maybe you also need": things bought before (newest first), then common products,
 * without anything already on the list. At most `limit`.
 */
export function suggestProducts(onList: string[], boughtBefore: string[], common: string[], limit = 10): string[] {
  const taken = new Set(onList.map(norm));
  const out: string[] = [];
  for (const name of [...boughtBefore, ...common]) {
    const n = norm(name);
    if (!n || taken.has(n)) continue;
    taken.add(n);
    out.push(name.trim());
    if (out.length === limit) break;
  }
  return out;
}
