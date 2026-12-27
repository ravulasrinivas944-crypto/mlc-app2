/* Demo backend for `npm run demo`: in-memory data with UUID ids, signed in as the admin. Never used in real builds. */
/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>;
const uuid = (n: number) => `8260c795-e2e6-4145-9fdb-${String(n).padStart(12, '0')}`;
const first = ['Ramesh', 'Suresh', 'Lakshmi', 'Anil', 'Kavitha', 'Ravi', 'Sunitha', 'Mahesh', 'Padma', 'Srinivas'];
const last = ['Reddy', 'Goud', 'Rao', 'Yadav', 'Kumar', 'Kodadala', 'Ravula'];
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];
const now = Date.now();
const members: Row[] = Array.from({ length: 420 }, (_, i) => ({
  id: uuid(i + 1), ward: i < 120 ? '3' : String((i % 12) + 1), name: pick(first) + ' ' + pick(last), rel_type: pick(['F', 'H', 'F']), rel_name: pick(first) + ' ' + pick(last),
  house: `7-1-${Math.floor(i / 3) + 1}`, street: pick(['Main Road', 'Panagal', 'VT Colony', 'Ramnagar']), phone: i % 6 ? '98480' + String(10000 + i) : '', village: 'Nalgonda',
  age: String(25 + (i % 40)), review: i % 37 === 0 ? 'Maybe registered as ' + pick(first) + ' (PS 805, Sl 12)' : '', status: pick(['registered', 'not_registered', 'not_registered', '']),
  ps_no: i % 3 ? '' : String(793 + (i % 39)), ps_name: i % 3 ? '' : 'DVK Road, Nalgonda – St. Alphons High School, Room No.7', serial_no: i % 3 ? '' : String(1 + i), updated_at: new Date(now - 86400e3).toISOString(),
}));
// a few Thipparthy Mandal voters (wards are village names)
['Thipparthy', 'Kesharajupally', 'Pajjur', 'Mamidala', 'Other villages'].forEach((v, k) => { for (let j = 0; j < 12; j++) members.push({ ...members[k * 12 + j], id: uuid(1000 + k * 12 + j), ward: v, village: v === 'Other villages' ? 'Kanagal' : v, house: `${k + 1}-${j + 3}` }); });
// made-up MLA voters (the real roll is never in the code)
const booths = ['Grama Panchayat Office, Sample Village', 'Primary School (East), Model Nagar', 'Primary School (West), Model Nagar', 'High School Room 1, Demo Colony', 'High School Room 2, Demo Colony', 'Junior College, Test Road'];
const mlaVoters: Row[] = booths.flatMap((_, b) => Array.from({ length: b === 0 ? 1130 : 180 + b * 37 }, (_x, i) => { return { part_no: b + 1, serial: i + 1, name: pick(first) + ' ' + pick(last), rel_type: pick(['F', 'H']), rel_name: pick(first) + ' ' + pick(last), house: `${b + 1}-${Math.floor(i / 4) + 1}`, age: 18 + Math.floor(rnd() * 65), gender: pick(['M', 'F']), epic: 'DEMO' + String((b + 1) * 10000 + i) }; }));
const mlaParts: Row[] = booths.map((name, b) => { const l = mlaVoters.filter((v) => v.part_no === b + 1); return { part_no: b + 1, name, voters: l.length, male: l.filter((v) => v.gender === 'M').length, female: l.filter((v) => v.gender === 'F').length }; });
const emails = ['lakshmi99@example.test', 'ramesh.k@example.test', 'ravulasrinivas994@gmail.com'];
const activity: Row[] = Array.from({ length: 160 }, (_, i) => ({
  id: i + 1, user_email: pick(emails), user_id: 'u', action: pick(['contact_whatsapp', 'contact_whatsapp', 'contact_call', 'contact_sms']), record_count: 1,
  created_at: new Date(now - rnd() * 12 * 86400e3).toISOString(), member_id: uuid(1 + Math.floor(rnd() * 200)), ward: '3', detail: null,
}));
const db: Record<string, Row[]> = { members, member_deletions: [], tester_activity: activity, app_settings: [], mla_parts: location.search.includes('nomla') ? [] : mlaParts, mla_voters: mlaVoters };
if (location.search.includes('nomla')) mlaVoters.length = 0;
(window as any).__demoDb = db;
// ?viewer: sign in as a view-only login (reads the masked view, like the real server)
const asViewer = location.search.includes('viewer');
db.app_viewers = asViewer ? [{ email: 'brs@gmail.com' }] : [];
const maskPhone = (p: string) => (p ? p.slice(0, 2) + '•'.repeat(Math.max(p.length - 4, 0)) + p.slice(-2) : p);
Object.defineProperty(db, 'members_masked', { get: () => (asViewer ? members.map((r) => ({ ...r, phone: maskPhone(String(r.phone || '')) })) : []) });

class Q {
  f: ((r: Row) => boolean)[] = []; op = 'select'; payload: any = null; one = false; rng: [number, number] | null = null; sorts: [string, boolean][] = [];
  constructor(public t: string) {}
  select() { return this; }
  order(k: string, o?: { ascending?: boolean }) { this.sorts.push([k, o?.ascending !== false]); return this; }
  range(a: number, b: number) { this.rng = [a, b]; return this; }
  limit(n: number) { this.rng = [0, n - 1]; return this; }
  eq(k: string, v: any) { this.f.push((r) => String(r[k]) === String(v)); return this; }
  in(k: string, v: any[]) { this.f.push((r) => v.map(String).includes(String(r[k]))); return this; }
  gte(k: string, v: string) { this.f.push((r) => r[k] >= v); return this; }
  gt(k: string, v: string) { this.f.push((r) => r[k] > v); return this; }
  like(k: string, v: string) { const p = v.replace('%', ''); this.f.push((r) => String(r[k]).startsWith(p)); return this; }
  not(k: string) { this.f.push((r) => r[k] != null); return this; }
  or(expr: string) { const m = /gt\."(.+?)",and\(updated_at\.eq\."(.+?)",id\.gt\."(.*?)"\)/.exec(expr); if (m) this.f.push((r) => r.updated_at > m[1] || (r.updated_at === m[2] && String(r.id) > m[3])); return this; }
  insert(p: any) { this.op = 'insert'; this.payload = p; return this; }
  update(p: any) { this.op = 'update'; this.payload = p; return this; }
  upsert(p: any) { this.op = 'upsert'; this.payload = p; return this; }
  delete() { this.op = 'delete'; return this; }
  single() { this.one = true; return this; } maybeSingle() { this.one = true; return this; }
  run() {
    if (!navigator.onLine) return { data: null, error: { message: 'TypeError: Failed to fetch' } };
    const T = (db[this.t] ||= []); const m = (r: Row) => this.f.every((f) => f(r)); const ts = new Date().toISOString(); let data: any;
    if (this.op === 'select') { data = T.filter(m); for (const [k, asc] of [...this.sorts].reverse()) data.sort((a: Row, b: Row) => (asc ? 1 : -1) * String(a[k]).localeCompare(String(b[k]), undefined, { numeric: typeof a[k] === 'number' })); if (this.rng) data = data.slice(this.rng[0], this.rng[1] + 1); }
    else if (this.op === 'insert') { data = [].concat(this.payload).map((r: Row) => ({ created_at: ts, ...r, updated_at: ts })); T.push(...data); }
    else if (this.op === 'update') { data = T.filter(m); data.forEach((r: Row) => Object.assign(r, this.payload, { updated_at: ts })); }
    else if (this.op === 'upsert') { [].concat(this.payload).forEach((p: Row) => { const i = T.findIndex((r) => ('part_no' in p ? r.part_no === p.part_no && r.serial === p.serial : r.key === p.key)); if (i >= 0) T[i] = p; else T.push(p); }); data = this.payload; }
    else { db[this.t] = T.filter((r) => !m(r)); data = []; }
    data = JSON.parse(JSON.stringify(data));
    return { data: this.one ? data[0] || null : data, error: null };
  }
  then(res: any, rej: any) { return new Promise((r) => setTimeout(r, 120)).then(() => this.run()).then(res, rej); }
}
const session = asViewer ? { user: { id: 'demo-viewer', email: 'brs@gmail.com', user_metadata: { name: 'Guest' } } } : { user: { id: 'demo-admin', email: 'ravulasrinivas994@gmail.com', user_metadata: { name: 'Srinivas' } } };
const team = [{ id: 'demo-admin', email: 'ravulasrinivas994@gmail.com', name: 'Srinivas', last_sign_in_at: new Date().toISOString(), disabled: false, admin: true },
  { id: 'u2', email: 'lakshmi99@example.test', name: 'Lakshmi', last_sign_in_at: new Date(now - 3600e3).toISOString(), disabled: false, admin: false }];

export const SUPA_URL = 'demo', SUPA_KEY = 'demo', LOGIN_KEY = 'demo-login';
export const sb: any = {
  from: (t: string) => new Q(t),
  rpc: async (f: string, { q, p_part, p_serial, p_phone }: any) => { await new Promise((r) => setTimeout(r, 150));
    if (!navigator.onLine) return { data: null, error: { message: 'TypeError: Failed to fetch' } };
    if (f === 'mla_set_phone') { mlaVoters.find((v) => v.part_no === p_part && v.serial === p_serial)!.phone = p_phone; mlaParts.find((p) => p.part_no === p_part)!.phones = mlaVoters.filter((v) => v.part_no === p_part && v.phone).length; return { data: null, error: null }; }
    const w = q.toLowerCase().split(/\s+/).filter(Boolean); return { data: mlaVoters.filter((v) => w.every((x: string) => `${v.name} ${v.rel_name} ${v.house} ${v.epic}`.toLowerCase().includes(x))).slice(0, 60), error: null }; },
  channel: () => ({ on() { return this; }, subscribe() { return this; } }), removeChannel() {},
  auth: { getSession: async () => ({ data: { session: location.search.includes('login') ? null : session } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }), signOut: async () => ({}), signInWithPassword: async () => ({}) },
  functions: { invoke: async (_n: string, { body }: any) => {
    if (body.action === 'list') return { data: { users: team }, error: null };
    if (body.action === 'create') { team.push({ id: 'u' + team.length, email: body.email, name: body.name, last_sign_in_at: null as any, disabled: false, admin: false }); return { data: { ok: true }, error: null }; }
    const u = team.find((x) => x.id === body.id); if (u && body.action === 'rename') u.name = body.name; else if (u && body.action !== 'password') u.disabled = body.action === 'disable';
    return { data: { ok: true }, error: null };
  } },
};
