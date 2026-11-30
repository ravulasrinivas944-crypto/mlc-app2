import type { Member } from './types';

/** Same ward + same house number = one family. */
export const houseKey = (m: Pick<Member, 'house' | 'ward'>) => {
  const h = String(m.house || '').toLowerCase().replace(/^\s*(h\.?\s*no\.?|hno|house\s*no\.?)\s*[:.-]?\s*/, '').replace(/\s+/g, '');
  return h.length >= 2 ? m.ward + '|' + h : null;
};

export function familyIndex(members: Member[]): Map<string, Member[]> {
  const f = new Map<string, Member[]>();
  for (const m of members) {
    const k = houseKey(m);
    if (!k) continue;
    const l = f.get(k);
    if (l) l.push(m); else f.set(k, [m]);
  }
  return f;
}

export interface FamilyGroup { key: string; members: Member[] }
/** Groups a (filtered, ordered) list into families, keeping list order. */
export function groupFamilies(list: Member[]): FamilyGroup[] {
  const groups: FamilyGroup[] = [];
  const byKey = new Map<string, FamilyGroup>();
  for (const m of list) {
    const k = houseKey(m) || 'id:' + m.id;
    let g = byKey.get(k);
    if (!g) { g = { key: k, members: [] }; byKey.set(k, g); groups.push(g); }
    g.members.push(m);
  }
  return groups;
}
