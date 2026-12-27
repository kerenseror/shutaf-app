import { MAX_DESCRIPTION, parseAmount } from './expenses';
import { Minor } from './money';

/**
 * Helpers for the shared shopping list (spec §5, US-15 – US-16).
 * Items are written straight to public.shopping_items (RLS: active partners only);
 * finishing a shopping trip goes through public.complete_shopping, which checks
 * that every item is still open and records the purchase as one expense.
 */

export const MAX_ITEM_NAME = 60;

/** Trim and collapse whitespace. Returns null when nothing is left. */
export function normalizeItemName(text: string): string | null {
  const name = text.replace(/\s+/g, ' ').trim().slice(0, MAX_ITEM_NAME).trim();
  return name ? name : null;
}

/** An open item with the same name (ignoring case and spacing), if there is one. */
export function findOpenDuplicate<T extends { name: string }>(name: string, openItems: T[]): T | null {
  const key = normalizeItemName(name)?.toLocaleLowerCase();
  if (!key) return null;
  return openItems.find((i) => normalizeItemName(i.name)?.toLocaleLowerCase() === key) ?? null;
}

/**
 * How the purchase is split (spec: the buyer marks it "shared by everyone" or
 * "open to join"). complete_shopping has no participant list, so 'selected' is not offered.
 * The server forces 'all' anyway when every item is in a shared category.
 */
export type ShoppingSplit = 'all' | 'opt_in';

export interface FinishDraft {
  /** The items the buyer ticked. */
  itemIds: string[];
  totalText: string;
  split: ShoppingSplit;
}

export type FinishProblem = 'items' | 'amount';

/** The first thing wrong with the "finish shopping" form, or null when it can be sent. */
export function validateFinish(draft: FinishDraft, openItemIds: string[]): FinishProblem | null {
  if (!draft.itemIds.some((id) => openItemIds.includes(id))) return 'items';
  if (parseAmount(draft.totalText) === null) return 'amount';
  return null;
}

/**
 * The expense description: "<prefix>: milk, bread, …", cut to MAX_DESCRIPTION.
 * Falls back to the prefix alone when there are no names.
 */
export function shoppingDescription(prefix: string, names: string[]): string {
  const list = names.map((n) => n.trim()).filter(Boolean).join(', ');
  const full = list ? `${prefix}: ${list}` : prefix;
  return full.length <= MAX_DESCRIPTION ? full : `${full.slice(0, MAX_DESCRIPTION - 1).trimEnd()}…`;
}

/** Arguments for public.complete_shopping(apt, item_ids, total_minor, share_mode, description). */
export interface CompleteShoppingArgs {
  apt: string;
  item_ids: string[];
  total_minor: Minor;
  share_mode: ShoppingSplit;
  description: string;
}

/** Turn a valid draft into complete_shopping arguments. Only still-open, distinct items are sent. */
export function buildCompleteShoppingArgs(
  aptId: string,
  draft: FinishDraft,
  openItems: { id: string; name: string }[],
  descriptionPrefix: string,
): CompleteShoppingArgs {
  const openIds = openItems.map((i) => i.id);
  const problem = validateFinish(draft, openIds);
  if (problem) throw new Error(`Invalid shopping: ${problem}`);
  const ids = Array.from(new Set(draft.itemIds.filter((id) => openIds.includes(id))));
  const names = openItems.filter((i) => ids.includes(i.id)).map((i) => i.name);
  return {
    apt: aptId,
    item_ids: ids,
    total_minor: parseAmount(draft.totalText) as Minor,
    share_mode: draft.split,
    description: shoppingDescription(descriptionPrefix, names),
  };
}
