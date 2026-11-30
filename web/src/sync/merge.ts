/* Pure helpers used by the sync engine (kept separate so they are easy to test). */
import type { ActivityRow, ContactAction, Member, MemberRow, TeamContact } from '../lib/types';
import { fromRow } from '../lib/text';

/** Applies changed rows to the id->member map. Returns the newest updated_at seen. */
export function mergeRows(byId: Map<string, Member>, rows: MemberRow[], cursor: string): string {
  let max = cursor;
  for (const r of rows) {
    const m = fromRow(r);
    byId.set(m.id, m);
    if (r.updated_at && (!max || r.updated_at > max)) max = r.updated_at;
  }
  return max;
}

/** Sync position "updated_at|id": the last row seen, so the next sync asks only for rows strictly after it
    (many rows can share one updated_at after a bulk update). */
export function advanceCursor(cursor: string, rows: Pick<MemberRow, 'id' | 'updated_at'>[]): string {
  let [ts, id] = cursor ? cursor.split('|') : ['', ''];
  for (const r of rows) {
    const t = r.updated_at || '';
    if (t > ts || (t === ts && String(r.id) > id)) { ts = t; id = String(r.id); }
  }
  return ts ? ts + '|' + id : '';
}
/** PostgREST filter for rows after the cursor. */
export const afterCursor = (cursor: string) => {
  const [ts, id] = cursor.split('|');
  return `updated_at.gt."${ts}",and(updated_at.eq."${ts}",id.gt."${id}")`;
};

export type TeamMap = Record<string, TeamContact[]>;
/** Adds one contact (from tester_activity) to {memberId: contacts}, newest first, ignoring near-duplicates. */
export function addTeamContact(map: TeamMap, e: Pick<ActivityRow, 'member_id' | 'user_email' | 'action' | 'created_at' | 'detail'>): TeamMap {
  if (e.member_id == null || !String(e.action).startsWith('contact_')) return map;
  const k = String(e.member_id);
  const c: TeamContact = { email: String(e.user_email || '').toLowerCase(), action: String(e.action).replace('contact_', '') as ContactAction, at: e.created_at, family: e.detail === 'family' };
  const l = map[k] || [];
  if (l.some((x) => x.email === c.email && x.action === c.action && Math.abs(Date.parse(x.at) - Date.parse(c.at)) < 15000)) return map;
  map[k] = [...l, c].sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, 20);
  return map;
}

/* ---------- offline edit queue ---------- */
export type Op =
  | { opId: string; k: 'member.update'; id: string; row: Partial<MemberRow>; t: string }
  | { opId: string; k: 'member.insert'; row: Partial<MemberRow>; t: string }
  | { opId: string; k: 'member.delete'; id: string; t: string }
  | { opId: string; k: 'activity'; row: Record<string, unknown>; t: string }
  | { opId: string; k: 'setting'; key: string; value: unknown; t: string };

/** Adds an op, folding it into queued work for the same member so the queue stays short. */
export function enqueue(queue: Op[], op: Op): Op[] {
  if (op.k === 'member.update') {
    const i = queue.findIndex((q) => (q.k === 'member.update' && q.id === op.id) || (q.k === 'member.insert' && q.row.id === op.id));
    if (i >= 0) {
      const q = queue[i];
      const merged = { ...q, row: { ...(q as { row: Partial<MemberRow> }).row, ...op.row } } as Op;
      return [...queue.slice(0, i), merged, ...queue.slice(i + 1)];
    }
  }
  if (op.k === 'member.delete') {
    const ins = queue.findIndex((q) => q.k === 'member.insert' && q.row.id === op.id);
    const rest = queue.filter((q) => !(q.k === 'member.update' && q.id === op.id));
    if (ins >= 0) return rest.filter((q) => !(q.k === 'member.insert' && q.row.id === op.id));
    return [...rest, op];
  }
  if (op.k === 'setting') return [...queue.filter((q) => !(q.k === 'setting' && q.key === op.key)), op];
  return [...queue, op];
}

/** Errors worth retrying later (no connection) versus real rejections (permissions, bad data). */
export const isNetworkError = (e: unknown) => {
  const msg = String((e as { message?: string })?.message || e || '');
  return (typeof navigator !== 'undefined' && navigator.onLine === false) || /failed to fetch|networkerror|network request failed|load failed|fetch failed|timeout|aborted/i.test(msg);
};
