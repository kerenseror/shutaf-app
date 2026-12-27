import { parseDbTimestamp } from './expenses';

/**
 * Landlord requests (spec §8, US-24 – US-27). The server enforces every rule
 * (RLS requests_insert / messages_insert, public.update_request); these helpers
 * only validate the forms and decide what the UI offers.
 *
 * The table has no title column: the first line of the description is shown as the title.
 * Photos and videos (public.request_media + the request-media bucket) have no UI yet.
 */

export const REQUEST_CATEGORIES = ['plumbing', 'electricity', 'appliances', 'doors_windows', 'other'] as const;
export type RequestCategory = (typeof REQUEST_CATEGORIES)[number];

export const REQUEST_URGENCIES = ['low', 'normal', 'urgent'] as const;
export type RequestUrgency = (typeof REQUEST_URGENCIES)[number];

export const REQUEST_STATUSES = ['new', 'in_progress', 'handled'] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];

export const MAX_REQUEST_DESCRIPTION = 1000;
export const MAX_REQUEST_MESSAGE = 1000;
export const REQUEST_TITLE_LENGTH = 60;

export interface RequestDraft {
  category: RequestCategory | null;
  urgency: RequestUrgency;
  description: string;
}

export type RequestProblem = 'category' | 'description';

/** The first thing wrong with the new-request form, or null when it can be sent. */
export function validateRequestDraft(draft: RequestDraft): RequestProblem | null {
  if (!draft.category || !REQUEST_CATEGORIES.includes(draft.category)) return 'category';
  if (!draft.description.trim()) return 'description';
  return null;
}

/**
 * The row for a direct insert into public.maintenance_requests.
 * opened_by defaults to auth.uid() and status to 'new', which is what RLS requests_insert requires.
 */
export function buildRequestInsert(apartmentId: string, draft: RequestDraft) {
  if (!draft.category) throw new Error('category is required');
  return {
    apartment_id: apartmentId,
    category: draft.category,
    urgency: draft.urgency,
    description: draft.description.trim().slice(0, MAX_REQUEST_DESCRIPTION),
  };
}

/** The first non-empty line of the description, shortened for lists. */
export function requestTitle(description: string, max = REQUEST_TITLE_LENGTH): string {
  const line = description
    .split('\n')
    .map((l) => l.trim())
    .find((l) => l.length > 0);
  if (!line) return '';
  return line.length > max ? `${line.slice(0, max - 1).trimEnd()}…` : line;
}

export const isOpenRequest = (status: RequestStatus) => status !== 'handled';

/** A message can be added until the request is handled (RLS messages_insert). */
export const canReply = (status: RequestStatus) => status !== 'handled';

/** Statuses the landlord can move a request to. "handled" is final (update_request refuses changes after it). */
export function landlordNextStatuses(status: RequestStatus): RequestStatus[] {
  if (status === 'new') return ['in_progress', 'handled'];
  if (status === 'in_progress') return ['handled'];
  return [];
}

/** Trimmed message text, or null when there is nothing to send. */
export function normalizeMessage(text: string): string | null {
  const body = text.trim();
  if (!body) return null;
  return body.slice(0, MAX_REQUEST_MESSAGE);
}

interface Sortable {
  id: string;
  status: RequestStatus;
  urgency: RequestUrgency;
  created_at: string;
}

const URGENCY_RANK: Record<RequestUrgency, number> = { urgent: 0, normal: 1, low: 2 };

/** Open requests first (urgent first, then newest), then handled ones, newest first. */
export function sortRequests<T extends Sortable>(rows: T[]): T[] {
  const time = (r: T) => parseDbTimestamp(r.created_at)?.getTime() ?? 0;
  return [...rows].sort((a, b) => {
    const openA = isOpenRequest(a.status) ? 0 : 1;
    const openB = isOpenRequest(b.status) ? 0 : 1;
    if (openA !== openB) return openA - openB;
    if (openA === 0 && URGENCY_RANK[a.urgency] !== URGENCY_RANK[b.urgency]) {
      return URGENCY_RANK[a.urgency] - URGENCY_RANK[b.urgency];
    }
    return time(b) - time(a) || a.id.localeCompare(b.id);
  });
}

/** Number of requests that are not handled yet. */
export const countOpenRequests = (rows: { status: RequestStatus }[]) =>
  rows.filter((r) => isOpenRequest(r.status)).length;
