import type { Member, Status } from './types';

export function parseCSV(t: string): string[][] {
  const rows: string[][] = [];
  let r: string[] = [], c = '', q = false;
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (q) {
      if (ch === '"') { if (t[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') { r.push(c); c = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && t[i + 1] === '\n') i++; r.push(c); rows.push(r); r = []; c = ''; }
    else c += ch;
  }
  if (c || r.length) { r.push(c); rows.push(r); }
  return rows.filter((x) => x.some((y) => y.trim()));
}

/** CSV header (lower-case, letters only) -> member field */
export const HEADER_MAP: Record<string, keyof Member> = {
  ward: 'ward', name: 'name', reltype: 'relType', relationtype: 'relType', relname: 'relName', relationname: 'relName',
  houseno: 'house', house: 'house', housenumber: 'house', address: 'house', street: 'street', streetarea: 'street', area: 'street',
  phone: 'phone', mobile: 'phone', phonenumber: 'phone', village: 'village', villagetown: 'village', town: 'village', age: 'age',
  status: 'status', voterstatus: 'status', registration: 'status', registered: 'status', psno: 'psNo', pollingstationno: 'psNo',
  pollingstationnumber: 'psNo', boothno: 'psNo', partno: 'psNo', psname: 'psName', pollingstationname: 'psName',
  pollingstation: 'psName', boothname: 'psName', serialno: 'serial', slno: 'serial', serial: 'serial', serialnumber: 'serial',
};

export const normStatus = (s: string): Status => {
  const x = String(s || '').toLowerCase().replace(/[^a-z]/g, '');
  return /^(not|un|non)/.test(x) ? 'not_registered' : /regist/.test(x) ? 'registered' : '';
};

export const toCSV = (l: Member[]) =>
  ['ward,name,relType,relName,house,street,phone,village,age,status,psNo,psName,serialNo']
    .concat(l.map((m) => [m.ward, m.name, m.relType, m.relName, m.house, m.street, m.phone, m.village, m.age, m.status, m.psNo, m.psName, m.serial]
      .map((x) => '"' + String(x || '').replace(/"/g, '""') + '"').join(',')))
    .join('\n');

/** Same ward, same name, and same phone or house (or neither given) */
export const sameMember = (x: Member, m: Partial<Member>) =>
  x.id !== m.id && x.ward === m.ward && x.name.trim().toLowerCase() === String(m.name || '').trim().toLowerCase() &&
  ((!!m.phone && x.phone === m.phone) || (!!m.house && x.house.toLowerCase() === m.house.toLowerCase()) || (!m.phone && !m.house));

export function duplicateIndex(list: Member[]) {
  const ix = new Map<string, Member[]>();
  const key = (m: Partial<Member>) => m.ward + '|' + String(m.name || '').trim().toLowerCase();
  const add = (m: Member) => { const k = key(m); const l = ix.get(k); if (l) l.push(m); else ix.set(k, [m]); };
  list.forEach(add);
  return { add, find: (m: Partial<Member>) => (ix.get(key(m)) || []).find((x) => sameMember(x, m)) };
}
