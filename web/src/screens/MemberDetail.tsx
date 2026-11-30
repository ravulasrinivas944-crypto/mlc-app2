import { useEffect, useMemo, useState } from 'react';
import { useApp, useData } from '../app/context';
import { familyIndex, houseKey } from '../lib/families';
import { ago, fmt, relText, STATUS, wardLabel } from '../lib/text';
import type { Member, Status } from '../lib/types';
import { nav, useNav } from '../nav/nav';
import { store } from '../sync/store';
import { useFeedback } from '../ui/feedback';
import { Icon, type IconName } from '../ui/Icon';
import { Avatar, CONTACT_ICON, CONTACT_LABEL, Empty, StatusBadge, TeamLine, WardBadge, who } from '../ui/parts';
import { Actions, type ContactApi } from './cards';

export function MemberDetail({ id, c }: { id: string; c: ContactApi }) {
  const data = useData(), app = useApp(), fb = useFeedback(), { navIds } = useNav();
  const m = data.byId.get(id);
  const fam = useMemo(() => familyIndex(data.members), [data.members]);
  if (!m) return data.phase === 'ready' ? <Empty icon="users" title="Member not found">This member may have been removed.</Empty> : null;

  const team = data.team[m.id] || [];
  const idx = navIds.indexOf(m.id);
  const prev = idx > 0 ? navIds[idx - 1] : '', next = idx >= 0 && idx < navIds.length - 1 ? navIds[idx + 1] : '';
  const family = (houseKey(m) && fam.get(houseKey(m)!)) || [m];
  const others = family.filter((x) => x.id !== m.id);
  const pendingFamily = others.filter((x) => !(data.team[x.id] || []).length);

  const setStatus = (s: Status) => {
    if (m.status === s) return;
    store.updateMember(m.id, { status: s });
    store.log('status_change', 1, { member_id: m.id, ward: m.ward, detail: s || 'unknown' });
    fb.toast(`${m.name}: ${s ? STATUS[s].label : 'status cleared'}.`);
  };
  const info: [IconName, string, string][] = ([
    ['family', 'Relation', relText(m)], ['house', 'House No.', m.house], ['pin', 'Street / Area', m.street], ['village', 'Village / Town', m.village],
    ['cake', 'Age', m.age], ['phone', 'Phone', m.phone], ['alert', 'To check', m.review],
  ] as [IconName, string, string][]).filter((r) => r[2]);

  return (
    <div className="stack detail-pad" style={{ gap: 12 }}>
      {idx >= 0 && navIds.length > 1 && (
        <div className="pager">
          <button className="btn btn--secondary" aria-label="Previous member" disabled={!prev} onClick={() => nav.step(prev, 'prev')}><Icon n="back" s={18} /></button>
          <span className="pager__label">{fmt(idx + 1)} of {fmt(navIds.length)}<small>Swipe left or right for the next member</small></span>
          <button className="btn btn--secondary" aria-label="Next member" disabled={!next} onClick={() => nav.step(next, 'next')}><Icon n="fwd" s={18} /></button>
        </div>
      )}
      <section className="card profile">
        <Avatar name={m.name} size="lg" />
        <h2>{m.name}</h2>
        <div className="row" style={{ justifyContent: 'center' }}><WardBadge w={m.ward} /><StatusBadge s={m.status} />{m.review && <span className="badge badge--review">To check</span>}</div>
        {team.length > 0 && <div style={{ marginTop: 8 }}><TeamLine list={team} me={app.email} /></div>}
      </section>

      <section className="card">
        <h3 className="section-title" style={{ marginTop: 0 }}>Voter status</h3>
        <div className="status-seg" role="group" aria-label="Voter status">
          {([['not_registered', 'Not registered'], ['registered', 'Registered'], ['', 'Unknown']] as [Status, string][]).map(([k, l]) => (
            <button key={k || 'u'} className={'is-' + (k || 'unknown')} aria-pressed={m.status === k} onClick={() => setStatus(k)}>{l}</button>
          ))}
        </div>
      </section>

      <section className="card">
        <h3 className="section-title" style={{ marginTop: 0 }}>Details</h3>
        <div className="kv">{info.map(([i, k, v]) => <div key={k} className="kv__row"><span className="kv__icon"><Icon n={i} s={18} /></span><span><small>{k}</small><b>{v}</b></span></div>)}</div>
      </section>

      <Polling m={m} />

      {others.length > 0 && (
        <section className="card">
          <h3 className="section-title" style={{ marginTop: 0 }}>Family · same house</h3>
          <p className="muted" style={{ margin: 0 }}>{family.length} votes in this house{family.filter((x) => x.status === 'registered').length ? ` · ${family.filter((x) => x.status === 'registered').length} registered` : ''}{family.filter((x) => x.status === 'not_registered').length ? ` · ${family.filter((x) => x.status === 'not_registered').length} not registered` : ''}</p>
          {others.map((x) => (
            <button key={x.id} className="family__row" onClick={() => nav.openMember(x.id, family.map((f) => f.id))}>
              <Avatar name={x.name} size="sm" status={x.status} />
              <span style={{ flex: 1, minWidth: 0 }}><b style={{ display: 'block' }}>{x.name}</b><span className="faint">{relText(x) || x.street}</span><br /><TeamLine list={data.team[x.id] || []} me={app.email} /></span>
              <StatusBadge s={x.status} /><Icon n="fwd" s={16} />
            </button>
          ))}
          {pendingFamily.length > 0 && (
            <button className="btn btn--secondary btn--block viewer-hide" style={{ marginTop: 10 }} onClick={() => { pendingFamily.forEach((x) => store.recordContact('call', x, { family: true })); fb.toast(`Marked ${pendingFamily.length} more as contacted.`); }}>
              <Icon n="users" s={16} />Spoke to the family: mark {pendingFamily.length} more as contacted
            </button>
          )}
        </section>
      )}

      <section className="card">
        <h3 className="section-title" style={{ marginTop: 0 }}>Contact history · whole team</h3>
        <div className="history">
          {(['whatsapp', 'sms', 'call'] as const).map((a) => {
            const last = team.find((x) => x.action === a);
            return <div key={a} className={'history__cell' + (last ? ' is-done' : '')}><Icon n={CONTACT_ICON[a]} s={18} /><span>{CONTACT_LABEL[a]}</span><small>{last ? who(last.email, app.email) + ' · ' + ago(last.at) : 'Not yet'}</small></div>;
          })}
        </div>
        {team.length ? (
          <div className="timeline">{team.slice(0, 8).map((x, i) => (
            <div key={i} className="timeline__row"><Icon n={CONTACT_ICON[x.action]} s={14} /><b>{who(x.email, app.email)}</b><span>{x.family ? 'marked via family' : CONTACT_LABEL[x.action]}</span><small>{new Date(x.at).toLocaleString([], { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</small></div>
          ))}</div>
        ) : <p className="muted" style={{ margin: '10px 0 0' }}>Nobody in the team has contacted this person yet.</p>}
      </section>

      <div className="sticky-actions"><Actions m={m} c={c} big /></div>
      <span className="sr-only">{wardLabel(m.ward)}</span>
    </div>
  );
}

function Polling({ m }: { m: Member }) {
  const fb = useFeedback();
  const [edit, setEdit] = useState(false);
  const [v, setV] = useState({ psNo: m.psNo, serial: m.serial, psName: m.psName });
  useEffect(() => { setEdit(false); setV({ psNo: m.psNo, serial: m.serial, psName: m.psName }); }, [m.id, m.psNo, m.serial, m.psName]);
  const has = !!(m.psNo || m.serial || m.psName);
  const save = () => {
    store.updateMember(m.id, { psNo: v.psNo.trim(), serial: v.serial.trim(), psName: v.psName.trim() });
    store.log('member_edit', 1, { member_id: m.id, ward: m.ward, detail: 'polling' });
    setEdit(false); fb.toast('Polling details saved.');
  };
  return (
    <section className="card">
      <h3 className="section-title" style={{ marginTop: 0 }}><span>Polling station</span>{has && !edit && <button className="btn btn--ghost viewer-hide" onClick={() => setEdit(true)}>Edit</button>}</h3>
      {edit ? (
        <div className="stack">
          <div className="row" style={{ flexWrap: 'nowrap' }}>
            <label className="field grow" style={{ flex: 1 }}><span className="field__label">PS No.</span><input className="input" inputMode="numeric" value={v.psNo} onChange={(e) => setV({ ...v, psNo: e.target.value })} /></label>
            <label className="field grow" style={{ flex: 1 }}><span className="field__label">Serial No.</span><input className="input" inputMode="numeric" value={v.serial} onChange={(e) => setV({ ...v, serial: e.target.value })} /></label>
          </div>
          <label className="field"><span className="field__label">Polling station name</span><input className="input" value={v.psName} onChange={(e) => setV({ ...v, psName: e.target.value })} /></label>
          <div className="row"><button className="btn btn--secondary grow" onClick={() => setEdit(false)}>Cancel</button><button className="btn btn--primary grow" onClick={save}>Save</button></div>
        </div>
      ) : has ? (
        <div className="polling">
          <div><small>PS No.</small><b>{m.psNo || '—'}</b></div><div><small>Serial No.</small><b>{m.serial || '—'}</b></div>
          <div className="wide"><small>Polling station</small><b>{m.psName || '—'}</b></div>
        </div>
      ) : (
        <><p className="muted viewer-only" style={{ margin: 0 }}>Not added yet.</p>
        <button className="dashed viewer-hide" onClick={() => setEdit(true)}><Icon n="plus" s={18} /><span><b>Add polling station details</b>Ask on the call and add here.</span></button></>
      )}
    </section>
  );
}
