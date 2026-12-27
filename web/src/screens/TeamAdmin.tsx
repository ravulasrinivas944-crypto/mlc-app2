import { useEffect, useState } from 'react';
import { sb } from '../lib/supabase';
import { ago, shortName } from '../lib/text';
import { useFeedback } from '../ui/feedback';
import { Icon, WhatsAppIcon } from '../ui/Icon';
import { Avatar, Empty, Skeleton } from '../ui/parts';

const APP_LINK = 'https://ravulasrinivas944-crypto.github.io/mlc-app2/download.html';
interface User { id: string; email: string; name: string; last_sign_in_at: string | null; disabled: boolean; admin: boolean }
const genPass = () => { const c = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789', a = new Uint32Array(10); crypto.getRandomValues(a); return Array.from(a, (x) => c[x % c.length]).join(''); };
const loginText = (m: { name: string; email: string; password: string }) => `Namaste${m.name ? ' ' + m.name : ''} 🙏\nYour MLC Connect app login:\n\n📧 Email: ${m.email}\n🔑 Password: ${m.password}\n\n📲 Download the app: ${APP_LINK}`;

async function call<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await sb.functions.invoke('team-admin', { body });
  if (error) {
    let msg = error.message || String(error);
    try { const j = await (error as { context?: Response }).context?.json(); if (j?.error) msg = j.error; } catch { /* keep message */ }
    throw new Error(navigator.onLine ? msg : 'No internet connection.');
  }
  if (data?.error) throw new Error(data.error);
  return data as T;
}

export function TeamAdmin() {
  const fb = useFeedback();
  const [users, setUsers] = useState<User[] | null>(null);
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false); const [show, setShow] = useState(false); const [adding, setAdding] = useState(false);
  const [f, setF] = useState({ name: '', email: '', password: genPass() });
  const [made, setMade] = useState<{ name: string; email: string; password: string; reset?: boolean } | null>(null);
  const load = async () => { setErr(''); try { const d = await call<{ users: User[] }>({ action: 'list' }); setUsers(d.users.sort((a, b) => Number(b.admin) - Number(a.admin) || Number(a.disabled) - Number(b.disabled) || (a.name || a.email).localeCompare(b.name || b.email))); } catch (e) { setErr((e as Error).message); setUsers([]); } };
  useEffect(() => { load(); }, []);

  async function create() {
    const v = { name: f.name.trim(), email: f.email.trim().toLowerCase(), password: f.password };
    if (!/^\S+@\S+\.\S+$/.test(v.email)) { setErr('Enter a valid email address.'); return; }
    if (v.password.length < 8) { setErr('Password must be at least 8 characters.'); return; }
    setBusy(true); setErr('');
    try { await call({ action: 'create', ...v }); setMade(v); setF({ name: '', email: '', password: genPass() }); setShow(false); setAdding(false); window.scrollTo(0, 0); load(); } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  }
  async function act(u: User, action: 'disable' | 'enable' | 'password' | 'rename', extra: Record<string, string> = {}) {
    setBusy(true);
    try { await call({ action, id: u.id, ...extra }); fb.toast(action === 'rename' ? `Name changed to ${extra.name}.` : `${u.name || u.email}: ${action === 'disable' ? 'disabled' : action === 'enable' ? 'enabled' : 'password changed'}.`); load(); return true; }
    catch (e) { fb.toast(`Could not update ${u.name || u.email}: ${(e as Error).message}`, true); return false; }
    finally { setBusy(false); }
  }
  const share = (m: { name: string; email: string; password: string }) => { const t = loginText(m); if (navigator.share) navigator.share({ text: t }).catch(() => {}); else window.open('https://wa.me/?text=' + encodeURIComponent(t), '_blank', 'noopener'); };

  return (
    <div className="stack">
      {made && (
        <section className="card stack" style={{ borderColor: 'var(--ok)' }}>
          <h3 className="h3" style={{ color: 'var(--ok)' }}>{made.reset ? 'Password changed' : 'Team member added'} ✓</h3>
          <p className="muted" style={{ margin: 0 }}>Send these login details to {made.name || made.email}. The password is shown only now.</p>
          <div className="preview"><div className="preview__bubble"><div className="preview__text">{loginText(made)}</div></div></div>
          <div className="row" style={{ flexWrap: 'nowrap' }}><button className="btn btn--whatsapp" style={{ flex: 1 }} onClick={() => share(made)}><WhatsAppIcon />Send on WhatsApp</button><button className="btn btn--secondary" onClick={() => setMade(null)}>Done</button></div>
        </section>
      )}
      {!adding && <button className="btn btn--primary btn--lg btn--block" onClick={() => { setErr(''); setAdding(true); }}><Icon n="plus" s={22} w={2.4} />Add a team member</button>}
      {!adding && err && <p className="field__error" role="alert">{err}</p>}
      {adding && <section className="card stack" style={{ gap: 16 }}>
        <h3 className="h3">Add a team member</h3>
        <p className="muted" style={{ margin: 0 }}>They can sign in right away with this email and password.</p>
        <label className="field"><span className="field__label">Name</span><input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="e.g. Ramesh" /></label>
        <label className="field"><span className="field__label">Email</span><input className="input" type="email" autoComplete="off" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} placeholder="name@gmail.com" /></label>
        <label className="field"><span className="field__label">Password</span>
          <div className="row" style={{ flexWrap: 'nowrap' }}>
            <input className="input" style={{ flex: 1 }} type={show ? 'text' : 'password'} autoComplete="new-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
            <button className="btn btn--secondary" onClick={() => setShow(!show)}>{show ? 'Hide' : 'Show'}</button>
            <button className="btn btn--secondary" onClick={() => { setF({ ...f, password: genPass() }); setShow(true); }}>New</button>
          </div>
        </label>
        {err && <p className="field__error" role="alert" style={{ margin: 0 }}>{err}</p>}
        <div className="row"><button className="btn btn--secondary" onClick={() => { setErr(''); setAdding(false); }}>Cancel</button><button className="btn btn--primary grow" disabled={busy} onClick={create}>{busy ? 'Please wait…' : 'Add to team'}</button></div>
      </section>}
      <section className="card">
        <h3 className="section-title"><span>Team{users ? ` (${users.length})` : ''}</span><button className="btn btn--ghost" onClick={load}>Refresh</button></h3>
        {users === null ? <div className="stack">{[0, 1, 2].map((i) => <Skeleton key={i} h={52} />)}</div> : !users.length ? <Empty icon="users" title="No team members to show" /> : users.map((u) => (
          <div key={u.id} className="family__row" style={{ cursor: 'default', opacity: u.disabled ? 0.65 : 1 }}>
            <Avatar name={u.name || shortName(u.email)} size="sm" team />
            <span style={{ flex: 1, minWidth: 0 }}><b style={{ display: 'block' }}>{u.name || shortName(u.email)}{u.admin ? ' · Admin' : ''}</b><span className="faint" style={{ display: 'block' }}>{u.email}</span><span className="faint">{u.disabled ? 'Disabled – cannot sign in' : u.last_sign_in_at ? 'Last sign-in ' + ago(u.last_sign_in_at) : 'Not signed in yet'}</span></span>
            {!u.admin && <button className="icon-btn" aria-label={'Options for ' + (u.name || u.email)} onClick={() => fb.sheet([
              { icon: 'edit', label: 'Change name', onClick: async () => { const n = (await fb.prompt({ title: 'Change name', body: `Shown in the app and in reports for ${u.email}.`, label: 'Name', value: u.name || '' }) || '').trim(); if (!n || n === u.name) return; act(u, 'rename', { name: n }); } },
              { icon: 'edit', label: 'Set a new password', onClick: async () => { const pw = await fb.prompt({ title: 'New password', body: `For ${u.name || u.email}. At least 8 characters.`, label: 'Password', value: genPass() }); if (!pw) return; if (pw.length < 8) { fb.toast('Password must be at least 8 characters.', true); return; } if (await act(u, 'password', { password: pw })) setMade({ name: u.name, email: u.email, password: pw, reset: true }); } },
              u.disabled ? { icon: 'check', label: 'Enable sign-in', onClick: () => act(u, 'enable') }
                : { icon: 'x', label: 'Disable sign-in', danger: true, onClick: async () => { if (await fb.confirm({ title: `Disable ${u.name || u.email}?`, body: 'They will not be able to sign in. Their past work stays in the reports. You can enable them again later.', ok: 'Disable', danger: true })) act(u, 'disable'); } },
            ], u.name || u.email)}><Icon n="more" /></button>}
          </div>
        ))}
      </section>
    </div>
  );
}
