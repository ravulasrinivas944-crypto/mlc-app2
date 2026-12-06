import { useEffect, useMemo, useState } from 'react';
import { useAreaData } from '../app/context';
import { sb } from '../lib/supabase';
import { fmt, shortName, STATUS, wardLabel } from '../lib/text';
import type { ActivityRow } from '../lib/types';
import { Icon } from '../ui/Icon';
import { Avatar, Empty, Skeleton } from '../ui/parts';

const DAY = 864e5;
const startOfDay = (t: number) => { const x = new Date(t); x.setHours(0, 0, 0, 0); return x.getTime(); };
const PERIODS = [['today', 'Today'], ['yesterday', 'Yesterday'], ['7d', 'Last 7 days'], ['30d', 'Last 30 days']] as const;
type Period = (typeof PERIODS)[number][0];
const range = (p: Period): [number, number] => { const t0 = startOfDay(Date.now()); return p === 'today' ? [t0, t0 + DAY] : p === 'yesterday' ? [t0 - DAY, t0] : p === '7d' ? [t0 - 6 * DAY, t0 + DAY] : [t0 - 29 * DAY, t0 + DAY]; };
const isContact = (e: ActivityRow) => e.action.startsWith('contact_');
const extra = (e: ActivityRow) => e.detail === 'family' || e.detail === 'backfill';
const dateText = (t: number) => new Date(t).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
const LABELS: Record<string, string> = { sign_in: 'Signed in', member_add: 'Added member(s)', member_edit: 'Edited member', member_delete: 'Deleted member', contact_call: 'Call', contact_sms: 'SMS', contact_whatsapp: 'WhatsApp' };

export function Reports() {
  const data = useAreaData();
  const [events, setEvents] = useState<ActivityRow[] | null>(null);
  const [err, setErr] = useState('');
  const [p, setP] = useState<Period>('today');
  async function load() {
    setErr('');
    const since = new Date(startOfDay(Date.now()) - 29 * DAY).toISOString();
    let all: ActivityRow[] = [];
    try {
      for (let f = 0; f < 60000; f += 1000) {
        const { data: d, error } = await sb.from('tester_activity').select('*').gte('created_at', since).order('created_at', { ascending: false }).range(f, f + 999);
        if (error) throw error;
        all = all.concat(d as ActivityRow[]); if (d.length < 1000) break;
      }
      setEvents(all);
    } catch (e) { setErr(navigator.onLine ? String((e as Error).message || e) : 'No internet connection.'); }
  }
  useEffect(() => { load(); }, []);

  const r = useMemo(() => {
    if (!events) return null;
    const [a, b] = range(p);
    const ev = events.filter((e) => { const t = Date.parse(e.created_at); return t >= a && t < b; });
    const contacts = ev.filter((e) => isContact(e) && !extra(e));
    const cnt = (k: string) => contacts.filter((e) => e.action === 'contact_' + k).length;
    const people = new Set(ev.filter((e) => isContact(e) && e.member_id).map((e) => String(e.member_id)));
    const team: Record<string, { email: string; whatsapp: number; sms: number; call: number; people: Set<string>; adds: number; reg: number }> = {};
    for (const e of ev) {
      if (e.action === 'sign_in') continue;
      const u = (team[e.user_email] ||= { email: e.user_email, whatsapp: 0, sms: 0, call: 0, people: new Set(), adds: 0, reg: 0 });
      if (isContact(e)) { if (!extra(e)) (u as unknown as Record<string, number>)[e.action.slice(8)]++; if (e.member_id) u.people.add(String(e.member_id)); }
      else if (e.action === 'member_add') u.adds += e.record_count || 1;
      else if (e.action === 'status_change' && e.detail === 'registered') u.reg++;
    }
    const rows = Object.values(team).map((u) => ({ ...u, total: u.whatsapp + u.sms + u.call })).sort((x, y) => y.total - x.total);
    const t0 = startOfDay(Date.now()); const days = Array.from({ length: 14 }, (_, i) => t0 - (13 - i) * DAY);
    const perDay: Record<number, number> = {}; for (const e of events) if (isContact(e) && !extra(e)) { const k = startOfDay(Date.parse(e.created_at)); perDay[k] = (perDay[k] || 0) + 1; }
    const reached = new Set(events.filter((e) => isContact(e) && e.member_id).map((e) => String(e.member_id)));
    const wp: Record<string, { ward: string; total: number; reached: number }> = {};
    for (const m of data.members) if (m.status === 'not_registered') { const w = (wp[m.ward] ||= { ward: m.ward, total: 0, reached: 0 }); w.total++; if (reached.has(m.id)) w.reached++; }
    const wards = Object.values(wp).map((w) => ({ ...w, pct: w.total ? Math.round((w.reached * 100) / w.total) : 0 })).sort((x, y) => x.pct - y.pct || y.total - x.total);
    const nrT = wards.reduce((s, w) => s + w.total, 0), nrR = wards.reduce((s, w) => s + w.reached, 0);
    return { a, b, ev, contacts, cnt, people, regMarked: ev.filter((e) => e.action === 'status_change' && e.detail === 'registered').length, rows, days, perDay, max: Math.max(1, ...days.map((d) => perDay[d] || 0)), wards, nrT, nrR, nrPct: nrT ? Math.round((nrR * 100) / nrT) : 0, active: new Set(ev.map((e) => e.user_email)).size };
  }, [events, p, data.members]);

  if (err) return <Empty icon="chart" title="Could not load the report" action={<button className="btn btn--primary" onClick={load}>Try again</button>}>{err}</Empty>;
  if (!r) return <div className="stack"><Skeleton h={38} r={19} /><div className="kpis">{[0, 1, 2, 3].map((i) => <Skeleton key={i} h={96} r={20} />)}</div><Skeleton h={200} r={20} /></div>;

  const label = PERIODS.find((x) => x[0] === p)![1];
  const when = p === 'today' || p === 'yesterday' ? dateText(r.a) : dateText(r.a) + ' – ' + dateText(r.b - 1);
  const summary = [`📊 *MLC Connect – ${label} report*`, `🗓 ${when}`, '',
    `📞 Contacts: *${fmt(r.contacts.length)}* (WhatsApp ${fmt(r.cnt('whatsapp'))} · SMS ${fmt(r.cnt('sms'))} · Call ${fmt(r.cnt('call'))})`,
    `👥 People reached: *${fmt(r.people.size)}*`, `✅ Marked registered: *${fmt(r.regMarked)}*`, `🧑‍🤝‍🧑 Active team members: *${r.active}*`,
    `⚠️ Not registered followed up (30 days): *${fmt(r.nrR)} of ${fmt(r.nrT)}* (${r.nrPct}%)`,
    ...(r.rows.length ? ['', '*Team*', ...r.rows.slice(0, 10).map((u, i) => `${i + 1}. ${shortName(u.email)} – ${fmt(u.total)} contacts, ${fmt(u.people.size)} people`)] : []),
    ...(r.wards.length ? ['', '*Wards needing follow-up*', ...r.wards.slice(0, 5).map((w) => `• ${wardLabel(w.ward)}: ${w.pct}% (${fmt(w.reached)}/${fmt(w.total)})`)] : []),
  ].join('\n');
  const share = async () => { try { if (navigator.share) { await navigator.share({ text: summary }); return; } } catch (e) { if ((e as Error).name === 'AbortError') return; } window.open('https://wa.me/?text=' + encodeURIComponent(summary), '_blank', 'noopener'); };

  return (
    <div className="stack" style={{ gap: 14 }}>
      <div className="chips">{PERIODS.map(([k, l]) => <button key={k} className="chip" aria-pressed={p === k} onClick={() => setP(k)}>{l}</button>)}</div>
      <p className="muted" style={{ margin: 0 }}>{when} · <button className="btn btn--ghost" style={{ minHeight: 0, padding: 0 }} onClick={load}>Refresh</button></p>
      <div className="kpis">
        <div className="card kpi"><small>Contacts</small><b>{fmt(r.contacts.length)}</b><span>WA {r.cnt('whatsapp')} · SMS {r.cnt('sms')} · Call {r.cnt('call')}</span></div>
        <div className="card kpi"><small>People reached</small><b>{fmt(r.people.size)}</b><span>different members</span></div>
        <div className="card kpi"><small>Marked registered</small><b style={{ color: 'var(--ok)' }}>{fmt(r.regMarked)}</b><span>status changed</span></div>
        <div className="card kpi"><small>Active team</small><b>{fmt(r.active)}</b><span>people working</span></div>
      </div>
      <button className="btn btn--whatsapp btn--lg btn--block" onClick={share}><Icon n="msg" s={20} />Share {label.toLowerCase()} report on WhatsApp</button>
      <section className="card">
        <h3 className="section-title" style={{ marginTop: 0 }}>Daily contacts · last 14 days</h3>
        <div className="bars" role="img" aria-label="Daily contacts for the last 14 days">
          {r.days.map((d) => { const v = r.perDay[d] || 0; return <div key={d} className={'bar' + (d === startOfDay(Date.now()) ? ' is-today' : '')}><em>{v || ''}</em><i style={{ height: Math.max(3, Math.round((v * 100) / r.max)) + '%' }} /><small>{new Date(d).getDate()}</small></div>; })}
        </div>
      </section>
      <section className="card">
        <h3 className="section-title" style={{ marginTop: 0 }}>Team · {label.toLowerCase()}</h3>
        {r.rows.length ? r.rows.map((u, i) => (
          <div key={u.email} className="family__row" style={{ cursor: 'default' }}>
            <span className="faint" style={{ width: 18 }}>{i + 1}</span><Avatar name={shortName(u.email)} size="sm" />
            <span style={{ flex: 1, minWidth: 0 }}><b style={{ display: 'block' }}>{shortName(u.email)}</b><span className="faint">WA {u.whatsapp} · SMS {u.sms} · Call {u.call}{u.adds ? ` · +${u.adds} added` : ''}{u.reg ? ` · ${u.reg} registered` : ''}</span></span>
            <span style={{ textAlign: 'right' }}><b style={{ display: 'block', fontSize: 20, color: 'var(--brand-600)' }}>{fmt(u.total)}</b><span className="faint">{fmt(u.people.size)} people</span></span>
          </div>
        )) : <p className="muted">No team activity in this period.</p>}
      </section>
      <section className="card stack">
        <h3 className="section-title" style={{ margin: 0 }}>Not-registered follow-up by ward / village</h3>
        <p style={{ margin: 0 }}><b style={{ fontSize: 24 }}>{r.nrPct}%</b> <span className="muted">{fmt(r.nrR)} of {fmt(r.nrT)} contacted in the last 30 days</span></p>
        {r.wards.map((w) => (
          <div key={w.ward} className="ward-row"><span>{wardLabel(w.ward)}</span><span className="progress"><i className={w.pct < 35 ? 'is-low' : ''} style={{ width: w.pct + '%' }} /></span><span style={{ textAlign: 'right' }}><b>{w.pct}%</b><br /><span className="faint">{w.reached}/{w.total}</span></span></div>
        ))}
      </section>
      <details className="card">
        <summary style={{ cursor: 'pointer', fontWeight: 600 }}>Recent actions ({fmt(r.ev.length)})</summary>
        <div className="table-wrap"><table className="table"><thead><tr><th>Time</th><th>Who</th><th>Action</th><th>Ward</th></tr></thead>
          <tbody>{r.ev.slice(0, 150).map((e, i) => <tr key={e.id || i}><td>{new Date(e.created_at).toLocaleString()}</td><td>{shortName(e.user_email)}</td><td>{e.action === 'status_change' ? 'Status → ' + (e.detail && e.detail in STATUS ? STATUS[e.detail as keyof typeof STATUS].label : 'Unknown') : LABELS[e.action] || e.action}</td><td>{e.ward ? wardLabel(e.ward) : ''}</td></tr>)}</tbody></table></div>
      </details>
    </div>
  );
}
