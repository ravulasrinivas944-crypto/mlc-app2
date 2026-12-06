import type { Member, MemberRow, Status } from './types';

export const ADMIN_EMAIL = 'ravulasrinivas994@gmail.com';
export const WARDS = Array.from({ length: 48 }, (_, i) => String(i + 1));
export const wardLabel = (w: string) => (w === 'mixed' ? 'Mixed Data' : /^\d+$/.test(w) ? 'Ward ' + w : w);
export const RELS: Record<string, string> = { F: 'Father', H: 'Husband', M: 'Mother', W: 'Wife', O: 'Other' };
export const STATUS: Record<Exclude<Status, ''>, { label: string }> = {
  not_registered: { label: 'Not registered' },
  registered: { label: 'Registered' },
};

export const fromRow = (r: MemberRow): Member => ({
  id: String(r.id),
  ward: r.ward,
  name: r.name || '',
  relType: r.rel_type || '',
  relName: r.rel_name || '',
  house: r.house || '',
  street: r.street || '',
  phone: r.phone || '',
  village: r.village || '',
  age: r.age == null ? '' : String(r.age),
  review: r.review || '',
  status: (r.status === 'registered' || r.status === 'not_registered' ? r.status : '') as Status,
  psNo: r.ps_no || '',
  psName: r.ps_name || '',
  serial: r.serial_no || '',
  updatedAt: r.updated_at || '',
});

/** Columns the app may write. Only the keys given in `m` are included. */
export function toRow(m: Partial<Member>): Partial<MemberRow> {
  const map: [keyof Member, keyof MemberRow][] = [
    ['id', 'id'], ['ward', 'ward'], ['name', 'name'], ['relType', 'rel_type'], ['relName', 'rel_name'], ['house', 'house'],
    ['street', 'street'], ['phone', 'phone'], ['village', 'village'], ['age', 'age'], ['review', 'review'], ['status', 'status'],
    ['psNo', 'ps_no'], ['psName', 'ps_name'], ['serial', 'serial_no'],
  ];
  const out: Record<string, unknown> = {};
  for (const [a, b] of map) if (m[a] !== undefined) out[b] = m[a];
  return out as Partial<MemberRow>;
}

export const relText = (m: Pick<Member, 'relType' | 'relName'>) => [RELS[m.relType] || m.relType, m.relName].filter(Boolean).join(': ');

/* ---------- messages ---------- */
export const KEYS = ['name', 'relation', 'relation_type', 'relation_name', 'address', 'street', 'phone', 'ward', 'village'];
export const SAMPLE: Member = {
  id: 'sample', name: 'Ravi Kumar', relType: 'F', relName: 'Ramesh', house: '4-2-18', street: 'VT Colony', phone: '', village: 'Nalgonda',
  ward: '12', age: '', review: '', status: '', psNo: '', psName: '', serial: '', updatedAt: '',
};
const valuesOf = (m: Member): Record<string, string> => ({
  name: m.name, relation: relText(m), relation_type: RELS[m.relType] || m.relType || '', relation_name: m.relName, address: m.house,
  street: m.street, phone: m.phone, ward: wardLabel(m.ward), village: m.village,
});
export const fillMessage = (t: string, m: Member) => {
  const v = valuesOf(m);
  return t.replace(/\{(\w+)\}/g, (s, k: string) => (v[k.toLowerCase()] === undefined ? s : v[k.toLowerCase()] || '')).replace(/ {2,}/g, ' ');
};
export const unknownKeys = (t: string) => [...new Set([...t.matchAll(/\{(\w+)\}/g)].map((x) => x[1].toLowerCase()).filter((k) => !KEYS.includes(k)))];

/* ---------- phones ---------- */
const digits = (p: string) => (p || '').replace(/\D/g, '');
export const tenDigits = (p: string) => {
  let d = digits(p);
  if (d.length === 12 && d.startsWith('91')) d = d.slice(2);
  else if (d.length === 11 && d[0] === '0') d = d.slice(1);
  return d;
};
export const validPhone = (p: string) => /^[6-9]\d{9}$/.test(tenDigits(p));
export const waNumber = (p: string) => '91' + tenDigits(p);

/* ---------- formatting ---------- */
export const fmt = (n: number) => Number(n || 0).toLocaleString('en-IN');
export const ago = (t: string) => {
  const s = Math.max(0, (Date.now() - Date.parse(t)) / 1000);
  return s < 60 ? 'just now' : s < 3600 ? Math.floor(s / 60) + ' min ago' : s < 86400 ? Math.floor(s / 3600) + ' hr ago' : Math.floor(s / 86400) + (s < 172800 ? ' day ago' : ' days ago');
};
export const shortName = (email: string) => {
  const s = (email || '').split('@')[0].replace(/[._\d]+/g, ' ').trim();
  return s ? s.replace(/\b\w/g, (c) => c.toUpperCase()) : email;
};
export const firstName = (n: string) => String(n || '').trim().split(/\s+/)[0] || '';
export const initials = (n: string) => (n || '?').trim().split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?';

const collator = new Intl.Collator('en', { sensitivity: 'base', numeric: true });
/** Street first (empty streets last), then name */
export const byStreetThenName = (a: Member, b: Member) => {
  const x = a.street.trim(), y = b.street.trim();
  if (!x !== !y) return x ? -1 : 1;
  return collator.compare(x, y) || collator.compare(a.name.trim(), b.name.trim());
};
