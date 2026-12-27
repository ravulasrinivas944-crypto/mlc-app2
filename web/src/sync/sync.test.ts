import { beforeEach, describe, expect, it, vi } from 'vitest';

/* In-memory fake of the parts of supabase-js the store uses. Ids are UUIDs, like the real database. */
type Row = Record<string, any>;
const db: Record<string, Row[]> = { members: [], member_deletions: [], tester_activity: [], app_settings: [] };
const calls: { table: string; op: string; filters: string[]; rows?: number }[] = [];
class Q {
  f: ((r: Row) => boolean)[] = []; names: string[] = []; op = 'select'; payload: any = null; one = false; rng: [number, number] | null = null; sortKeys: string[] = [];
  constructor(public t: string) {}
  select() { return this; }
  order(k: string) { this.sortKeys.push(k); return this; }
  range(a: number, b: number) { this.rng = [a, b]; return this; }
  eq(k: string, v: any) { this.names.push('eq:' + k); this.f.push((r) => String(r[k]) === String(v)); return this; }
  in(k: string, v: any[]) { this.f.push((r) => v.map(String).includes(String(r[k]))); return this; }
  gte(k: string, v: string) { this.names.push('gte:' + k); this.f.push((r) => r[k] >= v); return this; }
  gt(k: string, v: string) { this.names.push('gt:' + k); this.f.push((r) => r[k] > v); return this; }
  like(k: string, v: string) { const p = v.replace('%', ''); this.f.push((r) => String(r[k]).startsWith(p)); return this; }
  or(expr: string) {
    const m = /updated_at\.gt\."(.+?)",and\(updated_at\.eq\."(.+?)",id\.gt\."(.*?)"\)/.exec(expr)!;
    this.names.push('after:updated_at');
    this.f.push((r) => r.updated_at > m[1] || (r.updated_at === m[2] && String(r.id) > m[3]));
    return this;
  }
  limit(n: number) { this.rng = [0, n - 1]; return this; }
  not(k: string) { this.f.push((r) => r[k] != null); return this; }
  insert(p: any) { this.op = 'insert'; this.payload = p; return this; }
  update(p: any) { this.op = 'update'; this.payload = p; return this; }
  upsert(p: any) { this.op = 'upsert'; this.payload = p; return this; }
  delete() { this.op = 'delete'; return this; }
  single() { this.one = true; return this; } maybeSingle() { this.one = true; return this; }
  run() {
    if (net.fail) return { data: null, error: { message: net.fail } };
    if (net.refuseEdits && this.op !== 'select') return { data: null, error: { message: 'new row violates row-level security policy' } };
    if (!navigator.onLine) return { data: null, error: { message: 'TypeError: Failed to fetch' } };
    const T = (db[this.t] ||= []); const m = (r: Row) => this.f.every((f) => f(r)); let data: any;
    const now = new Date().toISOString();
    if (this.op === 'select') { data = T.filter(m); for (const k of [...this.sortKeys].reverse()) data.sort((a: Row, b: Row) => String(a[k]).localeCompare(String(b[k]))); if (this.rng) data = data.slice(this.rng[0], this.rng[1] + 1); }
    else if (this.op === 'insert') { data = [].concat(this.payload).map((r: Row) => ({ created_at: now, ...r, updated_at: now })); T.push(...data); }
    else if (this.op === 'update') { data = T.filter(m); data.forEach((r: Row) => Object.assign(r, this.payload, { updated_at: now })); }
    else if (this.op === 'upsert') { [].concat(this.payload).forEach((p: Row) => { const i = T.findIndex((r) => r.key === p.key); if (i >= 0) T[i] = p; else T.push(p); }); data = this.payload; }
    else { const gone = T.filter(m); db[this.t] = T.filter((r) => !m(r)); gone.forEach((r) => db.member_deletions.push({ member_id: r.id, deleted_at: now })); data = []; }
    calls.push({ table: this.t, op: this.op, filters: this.names, rows: Array.isArray(data) ? data.length : 1 });
    data = JSON.parse(JSON.stringify(data));
    return { data: this.one ? data[0] || null : data, error: null };
  }
  then(res: any, rej: any) { return (net.waitFor && net.waitFor !== this.t ? Promise.resolve() : net.wait).then(() => this.run()).then(res, rej); }
}
/** The network between phone and server: every request (or only those for the table `waitFor`) waits for `wait`, then fails with `fail` if set. */
const net = { wait: Promise.resolve() as Promise<void>, waitFor: '', fail: '', refuseEdits: false };
vi.mock('../lib/supabase', () => ({ LOGIN_KEY: 'test-login', sb: { auth: {}, from: (t: string) => new Q(t), channel: () => ({ on() { return this; }, subscribe() { return this; } }), removeChannel() {} } }));

const { Store } = await import('./store');
const { idbGet } = await import('./idb');
const uuid = (n: number) => `8260c795-e2e6-4145-9fdb-${String(n).padStart(12, '0')}`;
let online = true;
Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => online });
const wait = (ms = 30) => new Promise((r) => setTimeout(r, ms));

beforeEach(() => {
  online = true; calls.length = 0; net.wait = Promise.resolve(); net.waitFor = ''; net.fail = ''; net.refuseEdits = false;
  db.members = Array.from({ length: 2500 }, (_, i) => ({ id: uuid(i + 1), ward: String((i % 48) + 1), name: 'Member ' + (i + 1), status: '', updated_at: '2026-11-01T00:00:00.000Z' }));
  db.member_deletions = []; db.tester_activity = []; db.app_settings = []; db.app_viewers = [];
});

describe('sync engine', () => {
  it('downloads everything once, then only what changed', async () => {
    const user = { id: 'u-' + Math.random(), email: 'Tester@Example.test' };
    const s1 = new Store(); await s1.start(user);
    expect(s1.state.members).toHaveLength(2500);
    await wait(1700); // saved to the phone
    s1.stop();

    db.members[10].name = 'Changed Name'; db.members[10].updated_at = '2026-11-20T00:00:00.000Z';
    db.members.splice(20, 1); db.member_deletions.push({ member_id: uuid(21), deleted_at: '2026-11-21T00:00:00.000Z' }); // after the first sync (newest row was 2026-11-01)
    calls.length = 0;

    const s2 = new Store(); await s2.start(user);
    const memberReads = calls.filter((c) => c.table === 'members' && c.op === 'select');
    expect(memberReads.every((c) => c.filters.includes('after:updated_at'))).toBe(true); // delta only, no full download
    expect(memberReads.reduce((n, c) => n + (c.rows || 0), 0)).toBeLessThan(10);
    expect(s2.state.byId.get(uuid(11))?.name).toBe('Changed Name');
    expect(s2.state.byId.has(uuid(21))).toBe(false);
    expect(s2.state.members).toHaveLength(2499);
    s2.stop();
  });

  it('keeps edits made offline and sends them when back online', async () => {
    const s = new Store(); await s.start({ id: 'u-off', email: 'a@b.test' });
    online = false;
    s.updateMember(uuid(5), { status: 'registered' });
    s.updateMember(uuid(5), { psNo: '805' });
    expect(s.state.byId.get(uuid(5))?.status).toBe('registered'); // shown immediately
    expect(s.state.pending).toBe(1); // two edits to one member are sent as one
    expect(db.members[4].status).toBe('');
    online = true; await s.flush();
    expect(db.members[4].status).toBe('registered');
    expect(db.members[4].ps_no).toBe('805');
    expect(s.state.pending).toBe(0);
    s.stop();
  });

  it('records contacts with the member UUID so the team can see them', async () => {
    const s = new Store(); await s.start({ id: 'u-c', email: 'Ramesh@Team.test' });
    const m = s.state.byId.get(uuid(7))!;
    s.recordContact('whatsapp', m);
    await wait();
    const row = db.tester_activity.find((r) => r.action === 'contact_whatsapp');
    expect(row?.member_id).toBe(uuid(7));
    expect(row?.user_email).toBe('ramesh@team.test');
    expect(s.state.team[uuid(7)][0]).toMatchObject({ action: 'whatsapp', email: 'ramesh@team.test' });
    s.stop();
  });

  it('an insert then delete made offline cancel out', async () => {
    const s = new Store(); await s.start({ id: 'u-x', email: 'x@y.test' });
    online = false;
    const added = s.addMember({ ward: '1', name: 'Temp', relType: 'F', relName: '', house: '', street: '', phone: '', village: '', age: '', review: '', status: '', psNo: '', psName: '', serial: '' });
    s.deleteMember(added.id);
    expect(s.state.pending).toBe(0);
    s.stop();
  });

  it('view-only login reads the masked view and never sends changes', async () => {
    db.members_masked = db.members.map((r) => ({ ...r, phone: '98••••••07' })); db.app_viewers = [{ email: 'brs@gmail.com' }];
    const s = new Store(); await s.start({ id: 'viewer-' + Math.random(), email: 'brs@gmail.com' });
    expect(s.state.viewer).toBe(true);
    expect(s.state.members).toHaveLength(2500);
    expect(calls.some((c) => c.table === 'members')).toBe(false); // never touches the real table
    calls.length = 0;
    const m = s.state.members[0];
    s.updateMember(m.id, { status: 'registered' });
    s.recordContact('call', m);
    s.deleteMember(m.id);
    s.saveSetting('x', { a: 1 });
    await wait();
    expect(s.state.pending).toBe(0);
    expect(calls.filter((c) => c.op !== 'select')).toHaveLength(0);
    expect(s.state.byId.get(m.id)?.status).toBe(m.status);
    s.stop();
  });
});

describe('weak or no signal', () => {
  const NEVER = new Promise<void>(() => {});
  /** A person who used the app before: the list is saved on this phone. */
  async function usedBefore() {
    const user = { id: 'u-' + Math.random(), email: 'a@b.test' };
    const s = new Store(); await s.start(user); s.stop(); await wait(50);
    calls.length = 0;
    return user;
  }

  it('shows the saved list while the server has not answered', async () => {
    const user = await usedBefore();
    net.wait = NEVER;
    const s = new Store(); s.start(user); await wait(100);
    expect(s.state.phase).toBe('ready');
    expect(s.state.members).toHaveLength(2500);
    s.stop();
  });

  it('shows the saved list with no signal at all', async () => {
    const user = await usedBefore();
    online = false;
    const s = new Store(); await s.start(user);
    expect(s.state).toMatchObject({ phase: 'ready', online: false, message: '' });
    expect(s.state.members).toHaveLength(2500);
    s.stop();
  });

  it('keeps an edit that could not be sent, also after a restart, and sends it by itself later', async () => {
    const user = await usedBefore();
    net.fail = 'TypeError: Failed to fetch (login not renewed yet)'; // the phone says online, the server cannot be reached
    const s1 = new Store(); await s1.start(user);
    s1.updateMember(uuid(5), { status: 'registered' }); await wait();
    expect(s1.state.pending).toBe(1);
    expect(s1.state.message).toBe('Offline. Showing saved data.');
    s1.stop(); await wait(50);

    const s2 = new Store(); s2.retryMs = 60; await s2.start(user);
    expect(s2.state.pending).toBe(1);
    expect(s2.state.byId.get(uuid(5))?.status).toBe('registered');
    expect(db.members[4].status).toBe('');
    net.fail = ''; await wait(200); // signal is back; nobody presses anything
    expect(db.members[4].status).toBe('registered');
    expect(s2.state).toMatchObject({ pending: 0, message: '' });
    s2.stop();
  });

  it('keeps an edit when only the login is out of date, but not when the server refuses the edit itself', async () => {
    const user = await usedBefore();
    const s = new Store(); await s.start(user);
    const errors: string[] = []; s.onError = (e) => errors.push(e);
    net.fail = 'JWT expired';
    s.updateMember(uuid(6), { psNo: '805' }); await wait();
    expect(s.state.pending).toBe(1);
    expect(errors).toHaveLength(0);
    net.fail = ''; net.refuseEdits = true; await s.flush();
    expect(s.state.pending).toBe(0);
    expect(errors[0]).toContain('Could not save changes');
    s.stop();
  });

  it('waits longer after every failed try', async () => {
    const user = await usedBefore();
    net.fail = 'TypeError: Failed to fetch';
    const s = new Store(); s.retryMs = 40; await s.start(user);
    const tries = vi.spyOn(s, 'sync'); await wait(330); // after 40, 120 and 280 ms
    expect(tries).toHaveBeenCalledTimes(3);
    s.stop(); await wait(400);
    expect(tries).toHaveBeenCalledTimes(3); // and never again once stopped
  });

  it('removes the saved phone numbers when a login was changed to view-only', async () => {
    db.members.forEach((r) => { r.phone = '9848012345'; });
    const user = await usedBefore();
    db.members_masked = db.members.map((r) => ({ ...r, phone: '98••••••45' })); db.app_viewers = [{ email: user.email }];
    const cut = new Store(); cut.subscribe(() => { if (cut.state.viewer) net.fail = 'TypeError: Failed to fetch'; }); // signal is lost right after the server's answer
    await cut.start(user);
    expect(await idbGet('members:' + user.id)).toEqual([]); // at once: Android may close the app any moment
    cut.stop(); net.fail = '';

    const s = new Store(); await s.start(user);
    expect(s.state.viewer).toBe(true);
    expect(new Set(s.state.members.map((m) => m.phone))).toEqual(new Set(['98••••••45']));
    s.stop(); await wait(50);
    expect(new Set((await idbGet<Row[]>('members:' + user.id))!.map((r) => r.phone))).toEqual(new Set(['98••••••45']));
    online = false; // the next start without signal still knows it
    const again = new Store(); await again.start(user);
    expect(again.state.viewer).toBe(true);
    again.stop();
  });

  it.each(['app_viewers', 'members', 'tester_activity'])('never shows one person the list of the person before (late answer: %s)', async (table) => {
    let answer = () => {}; net.waitFor = table; net.wait = new Promise<void>((r) => { answer = r; });
    const s = new Store(); s.start({ id: 'first-' + Math.random(), email: 'first@b.test' }); await wait(50); // still asking the server
    online = false; s.start({ id: 'second-' + Math.random(), email: 'second@b.test' }); await wait(50);
    online = true; answer(); await wait(50); // now the answers for the first person arrive
    expect(s.state.members).toHaveLength(0);
    expect(s.state.phase).toBe('loading');
    s.stop();
  });

  it('leaves nothing on the phone after logging out', async () => {
    const user = await usedBefore();
    const s = new Store(); await s.start(user);
    s.updateMember(uuid(5), { status: 'registered' });
    await s.signOutAndForget(); await wait(1700); // longer than the delayed save
    expect(await idbGet('members:' + user.id)).toBeUndefined();
    expect(s.state.members).toHaveLength(0);
  });
});
