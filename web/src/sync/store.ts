/* Data engine for the app.
   - Opens instantly from the copy saved on the phone (IndexedDB).
   - Then downloads only members changed since the last sync (updated_at) and removals (member_deletions).
     A full download happens on first use, if the saved copy is older than 3 days, or if the server is not ready.
   - Edits are applied on screen immediately and saved in an outbox; the outbox is sent when online,
     so team members can keep working without signal. */
import type { RealtimeChannel } from '@supabase/supabase-js';
import { sb } from '../lib/supabase';
import { byStreetThenName, fromRow, toRow } from '../lib/text';
import type { ActivityRow, ContactAction, Member, MemberRow } from '../lib/types';
import { idbClear, idbGet, idbSet } from './idb';
import { addTeamContact, advanceCursor, afterCursor, enqueue, isNetworkError, mergeRows, type Op, type TeamMap } from './merge';

export type Phase = 'boot' | 'loading' | 'ready';
export interface SyncState {
  phase: Phase;
  members: Member[];
  byId: Map<string, Member>;
  team: TeamMap;
  pending: number;
  online: boolean;
  syncing: boolean;
  lastSync: string;
  lastFull: string;
  message: string;
}

const PAGE = 1000, FULL_EVERY_MS = 3 * 864e5, TEAM_DAYS = 60;
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => { const r = (Math.random() * 16) | 0; return (c === 'x' ? r : (r & 3) | 8).toString(16); }));

export class Store {
  state: SyncState = { phase: 'boot', members: [], byId: new Map(), team: {}, pending: 0, online: typeof navigator === 'undefined' ? true : navigator.onLine, syncing: false, lastSync: '', lastFull: '', message: '' };
  private listeners = new Set<() => void>();
  private outbox: Op[] = [];
  private cursor = ''; private delCursor = ''; private teamCursor = '';
  private user: { id: string; email: string } | null = null;
  private channels: RealtimeChannel[] = [];
  private flushing = false; private saveTimer: ReturnType<typeof setTimeout> | null = null;
  private applyTimer: ReturnType<typeof setTimeout> | null = null; private incoming: MemberRow[] = [];
  onError: (text: string) => void = () => {};

  subscribe = (fn: () => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; };
  getSnapshot = () => this.state;
  private set(p: Partial<SyncState>) { this.state = { ...this.state, ...p }; this.listeners.forEach((l) => l()); }
  private publish(byId: Map<string, Member>) {
    const members = [...byId.values()].sort(byStreetThenName);
    this.set({ byId, members });
    this.scheduleSave();
  }

  /* ---------- start / stop ---------- */
  /** View-only logins read the server's masked view (no real phone numbers) and never send changes. */
  private viewer = false;
  private get membersTable() { return this.viewer ? 'members_masked' : 'members'; }

  async start(user: { id: string; email: string; viewer?: boolean }) {
    if (this.user && this.user.id === user.id && this.viewer === !!user.viewer) return;
    this.stop();
    this.viewer = !!user.viewer;
    this.user = { id: user.id, email: user.email.toLowerCase() };
    const [rows, meta, team, outbox] = await Promise.all([
      idbGet<MemberRow[]>('members:' + user.id), idbGet<{ cursor: string; delCursor: string; teamCursor: string; lastFull: string; lastSync: string }>('meta:' + user.id),
      idbGet<TeamMap>('team:' + user.id), idbGet<Op[]>('outbox:' + user.id),
    ]);
    this.outbox = outbox || [];
    if (rows && rows.length && meta) {
      this.cursor = meta.cursor; this.delCursor = meta.delCursor; this.teamCursor = meta.teamCursor;
      const byId = new Map<string, Member>(); mergeRows(byId, rows, '');
      this.applyOutboxLocally(byId);
      this.set({ phase: 'ready', team: team || {}, pending: this.outbox.length, lastFull: meta.lastFull, lastSync: meta.lastSync });
      this.publish(byId);
    } else this.set({ phase: 'loading', pending: this.outbox.length });
    window.addEventListener('online', this.onOnline);
    window.addEventListener('offline', this.onOffline);
    document.addEventListener('visibilitychange', this.onVisible);
    this.listen();
    await this.sync();
  }
  stop() {
    this.channels.forEach((c) => sb.removeChannel(c)); this.channels = [];
    window.removeEventListener('online', this.onOnline); window.removeEventListener('offline', this.onOffline);
    document.removeEventListener('visibilitychange', this.onVisible);
    this.user = null;
  }
  async signOutAndForget() { this.stop(); await idbClear(); this.outbox = []; this.cursor = this.delCursor = this.teamCursor = ''; this.set({ phase: 'boot', members: [], byId: new Map(), team: {}, pending: 0 }); }
  private onOnline = () => { this.set({ online: true }); this.sync(); };
  private onOffline = () => this.set({ online: false });
  private onVisible = () => { if (document.visibilityState === 'visible') this.sync(); };

  /* ---------- download ---------- */
  async sync() {
    if (!this.user || this.state.syncing) return;
    if (!navigator.onLine) { this.set({ online: false, message: this.state.members.length ? '' : 'No internet connection.' }); return; }
    this.set({ syncing: true, online: true });
    try {
      await this.flush();
      const needFull = !this.cursor || !this.state.lastFull || Date.now() - Date.parse(this.state.lastFull) > FULL_EVERY_MS;
      if (needFull) await this.fullDownload(); else await this.deltaDownload();
      await this.teamDownload();
      this.set({ lastSync: new Date().toISOString(), message: '' });
      this.scheduleSave();
    } catch (e) {
      this.set({ message: isNetworkError(e) ? (this.state.members.length ? 'Offline. Showing saved data.' : 'No internet connection.') : 'Could not update: ' + String((e as Error).message || e) });
    } finally { this.set({ syncing: false }); }
  }
  private async fullDownload() {
    const byId = new Map<string, Member>();
    let cursor = '';
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await sb.from(this.membersTable).select('*').order('id').range(from, from + PAGE - 1);
      if (error) throw error;
      mergeRows(byId, data as MemberRow[], ''); cursor = advanceCursor(cursor, data as MemberRow[]);
      if (!data || data.length < PAGE) break;
    }
    this.cursor = cursor || new Date().toISOString() + '|';
    // deletions after this download happen later than the newest row we saw (server clock, not the phone's)
    this.delCursor = cursor.split('|')[0] || '1970-01-01T00:00:00Z';
    this.applyOutboxLocally(byId);
    this.set({ phase: 'ready', lastFull: new Date().toISOString() });
    this.publish(byId);
  }
  private async deltaDownload() {
    const byId = new Map(this.state.byId);
    let cursor = this.cursor, changed = 0;
    for (;;) { // keyset paging: each page starts after the last row of the previous one
      const { data, error } = await sb.from(this.membersTable).select('*').or(afterCursor(cursor)).order('updated_at').order('id').limit(PAGE);
      if (error) throw error;
      mergeRows(byId, data as MemberRow[], ''); cursor = advanceCursor(cursor, data as MemberRow[]); changed += data.length;
      if (!data || data.length < PAGE) break;
    }
    const del = await sb.from('member_deletions').select('member_id,deleted_at').gt('deleted_at', this.delCursor).order('deleted_at').limit(5000);
    if (del.error) {
      // Server not prepared for delta sync yet (supabase/sync-v2.sql): fall back to a full download
      if (/member_deletions|does not exist|schema cache/i.test(del.error.message)) { await this.fullDownload(); return; }
      throw del.error;
    }
    for (const d of del.data || []) { byId.delete(String(d.member_id)); if (d.deleted_at > this.delCursor) this.delCursor = d.deleted_at; }
    this.cursor = cursor;
    if (changed || (del.data || []).length) { this.applyOutboxLocally(byId); this.publish(byId); }
  }
  private async teamDownload() {
    const since = this.teamCursor || new Date(Date.now() - TEAM_DAYS * 864e5).toISOString();
    const team: TeamMap = { ...this.state.team };
    let latest = this.teamCursor;
    for (let from = 0; from < 60000; from += PAGE) {
      const { data, error } = await sb.from('tester_activity').select('user_email,action,member_id,created_at,detail').like('action', 'contact_%')
        .not('member_id', 'is', null).gt('created_at', since).order('created_at').range(from, from + PAGE - 1);
      if (error) return; // team view is optional (needs supabase/team-contacts.sql)
      for (const e of data as ActivityRow[]) { addTeamContact(team, e); if (!latest || e.created_at > latest) latest = e.created_at; }
      if (!data || data.length < PAGE) break;
    }
    this.teamCursor = latest || since;
    this.set({ team });
  }

  /* ---------- live updates ---------- */
  private listen() {
    const m = sb.channel('v2-members').on('postgres_changes', { event: '*', schema: 'public', table: 'members' }, (p) => {
      if (p.eventType === 'DELETE') { const byId = new Map(this.state.byId); byId.delete(String((p.old as MemberRow).id)); this.publish(byId); return; }
      this.incoming.push(p.new as MemberRow);
      if (!this.applyTimer) this.applyTimer = setTimeout(() => { // batch bursts (e.g. bulk imports) into one screen update
        const byId = new Map(this.state.byId); mergeRows(byId, this.incoming, ''); this.incoming = []; this.applyTimer = null; // cursor moves only on real syncs
        this.applyOutboxLocally(byId); this.publish(byId);
      }, 400);
    }).subscribe();
    const a = sb.channel('v2-team').on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'tester_activity' }, (p) => {
      const e = p.new as ActivityRow;
      if (e && String(e.action || '').startsWith('contact_') && e.member_id != null) this.set({ team: addTeamContact({ ...this.state.team }, e) });
    }).subscribe();
    this.channels = [m, a];
  }

  /* ---------- saving to the phone ---------- */
  private scheduleSave() {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => this.saveNow(), 1500);
  }
  private async saveNow() {
    if (!this.user) return;
    const id = this.user.id;
    const rows = this.state.members.map((m) => ({ ...toRow(m), updated_at: m.updatedAt }));
    await Promise.all([
      idbSet('members:' + id, rows),
      idbSet('meta:' + id, { cursor: this.cursor, delCursor: this.delCursor, teamCursor: this.teamCursor, lastFull: this.state.lastFull, lastSync: this.state.lastSync }),
      idbSet('team:' + id, this.state.team), idbSet('outbox:' + id, this.outbox),
    ]);
  }

  /* ---------- edits (optimistic + outbox) ---------- */
  private applyOutboxLocally(byId: Map<string, Member>) {
    for (const op of this.outbox) {
      if (op.k === 'member.update') { const m = byId.get(op.id); if (m) byId.set(op.id, { ...m, ...fromRow({ ...toRow(m), ...op.row, id: op.id } as MemberRow), updatedAt: m.updatedAt }); }
      else if (op.k === 'member.insert') byId.set(String(op.row.id), fromRow(op.row as MemberRow));
      else if (op.k === 'member.delete') byId.delete(op.id);
    }
  }
  private push(op: Op) {
    if (this.viewer && !(op.k === 'activity' && op.row.action === 'sign_in')) return; // view-only: nothing is sent
    this.outbox = enqueue(this.outbox, op);
    this.set({ pending: this.outbox.length });
    this.scheduleSave();
    this.flush();
  }
  private now = () => new Date().toISOString();

  updateMember(id: string, patch: Partial<Member>) {
    if (this.viewer) return;
    const m = this.state.byId.get(id); if (!m) return;
    const byId = new Map(this.state.byId); byId.set(id, { ...m, ...patch }); this.publish(byId);
    this.push({ opId: uuid(), k: 'member.update', id, row: toRow(patch), t: this.now() });
  }
  updateMany(ids: string[], patch: Partial<Member>) {
    if (this.viewer) return;
    const byId = new Map(this.state.byId);
    for (const id of ids) { const m = byId.get(id); if (m) { byId.set(id, { ...m, ...patch }); this.outbox = enqueue(this.outbox, { opId: uuid(), k: 'member.update', id, row: toRow(patch), t: this.now() }); } }
    this.publish(byId); this.set({ pending: this.outbox.length }); this.flush();
  }
  addMember(m: Omit<Member, 'id' | 'updatedAt'>): Member {
    const full: Member = { ...m, id: uuid(), updatedAt: this.now() };
    const byId = new Map(this.state.byId); byId.set(full.id, full); this.publish(byId);
    this.push({ opId: uuid(), k: 'member.insert', row: toRow(full), t: this.now() });
    return full;
  }
  deleteMember(id: string) {
    if (this.viewer) return;
    const byId = new Map(this.state.byId); byId.delete(id); this.publish(byId);
    this.push({ opId: uuid(), k: 'member.delete', id, t: this.now() });
  }
  saveSetting(key: string, value: unknown) { this.push({ opId: uuid(), k: 'setting', key, value, t: this.now() }); }
  log(action: string, count = 1, extra: { member_id?: string | null; ward?: string | null; detail?: string } = {}) {
    if (!this.user) return;
    this.push({ opId: uuid(), k: 'activity', row: { user_id: this.user.id, user_email: this.user.email, action, record_count: Math.min(500, Math.max(1, count)), ...extra }, t: this.now() });
  }
  recordContact(action: ContactAction, m: Member, opts: { family?: boolean } = {}) {
    if (!this.user || this.viewer) return;
    const at = this.now();
    this.set({ team: addTeamContact({ ...this.state.team }, { member_id: m.id, user_email: this.user.email, action: 'contact_' + action, created_at: at, detail: opts.family ? 'family' : '' }) });
    this.log('contact_' + action, 1, { member_id: m.id, ward: m.ward, ...(opts.family ? { detail: 'family' } : {}) });
    this.saveSetting('contact_status_' + this.user.id + '_' + m.id + '_' + action, { at }); // kept for the old app during the switch
  }

  /** Sends queued edits in order. Stops at the first connection problem and tries again later. */
  async flush() {
    if (this.flushing || !this.outbox.length || !navigator.onLine) return;
    this.flushing = true;
    try {
      while (this.outbox.length) {
        const op = this.outbox[0];
        try { await this.send(op); }
        catch (e) {
          if (isNetworkError(e)) break;
          this.onError(this.describe(op) + ': ' + String((e as Error).message || e));
          if (op.k === 'member.update' || op.k === 'member.delete') this.refetch(op.id);
        }
        this.outbox = this.outbox.filter((x) => x.opId !== op.opId);
        this.set({ pending: this.outbox.length });
      }
    } finally { this.flushing = false; this.scheduleSave(); }
  }
  private describe(op: Op) {
    if (op.k === 'member.update' || op.k === 'member.delete') return 'Could not save changes for ' + (this.state.byId.get(op.id)?.name || 'a member');
    if (op.k === 'member.insert') return 'Could not add ' + (op.row.name || 'a member');
    return op.k === 'setting' ? 'Could not save a setting' : 'Could not record activity';
  }
  private async send(op: Op) {
    if (op.k === 'member.update') {
      const { data, error } = await sb.from('members').update({ ...op.row, updated_at: this.now() }).eq('id', op.id).select().maybeSingle();
      if (error) throw error;
      if (data) { const byId = new Map(this.state.byId); mergeRows(byId, [data as MemberRow], ''); this.publish(byId); }
    } else if (op.k === 'member.insert') {
      const { error } = await sb.from('members').insert({ ...op.row, updated_at: this.now() });
      if (error) throw error;
    } else if (op.k === 'member.delete') {
      const { error } = await sb.from('members').delete().eq('id', op.id);
      if (error) throw error;
    } else if (op.k === 'setting') {
      const { error } = await sb.from('app_settings').upsert({ key: op.key, value: op.value });
      if (error) throw error;
    } else {
      let r = await sb.from('tester_activity').insert({ ...op.row, created_at: op.t });
      if (r.error && !isNetworkError(r.error)) { // older database without member/ward/detail columns
        const { member_id, ward, detail, ...base } = op.row; void member_id; void ward; void detail;
        r = await sb.from('tester_activity').insert({ ...base, action: base.action === 'status_change' ? 'member_edit' : base.action, created_at: op.t });
      }
      if (r.error) throw r.error;
    }
  }
  private async refetch(id: string) {
    const { data } = await sb.from(this.membersTable).select('*').eq('id', id).maybeSingle();
    const byId = new Map(this.state.byId);
    if (data) mergeRows(byId, [data as MemberRow], ''); else byId.delete(id);
    this.publish(byId);
  }

  /** Bulk import (online only): inserts new rows in chunks and returns how many were added. */
  async importRows(rows: Partial<Member>[], progress: (n: number) => void) {
    if (this.viewer) throw new Error('View-only access');
    let done = 0;
    for (let i = 0; i < rows.length; i += 500) {
      const chunk = rows.slice(i, i + 500).map((m) => ({ ...toRow({ ...m, id: uuid() }), updated_at: this.now() }));
      const { data, error } = await sb.from('members').insert(chunk).select();
      if (error) throw error;
      const byId = new Map(this.state.byId); mergeRows(byId, data as MemberRow[], ''); this.publish(byId);
      done += chunk.length; progress(done);
      this.log('member_add', chunk.length);
    }
    return done;
  }
}

export const store = new Store();
