import { useEffect, useMemo, useState } from 'react';
import { useApp, useData } from '../app/context';
import { familyIndex, houseKey } from '../lib/families';
import { ago, relText, STATUS, wardLabel } from '../lib/text';
import type { Member, Status } from '../lib/types';
import { nav } from '../nav/nav';
import { store } from '../sync/store';
import { useFeedback } from '../ui/feedback';
import { Icon } from '../ui/Icon';
import { Avatar, CONTACT_ICON, CONTACT_LABEL, Empty, StatusBadge, TeamLine, WardBadge, who } from '../ui/parts';
import { Actions, type ContactApi } from './cards';

export function MemberDetail({ id, c }: { id: string; c: ContactApi }) {
  const data = useData(), app = useApp(), fb = useFeedback();
  const m = data.byId.get(id);
  const fam = useMemo(() => familyIndex(data.members), [data.members]);
  if (!m) return data.phase === 'ready' ? <Empty icon="users" title="Member not found">This member may have been removed.</Empty> : null;

  const team = data.team[m.id] || [];
  const family = (houseKey(m) && fam.get(houseKey(m)!)) || [m];
  const others = family.filter((x) => x.id !== m.id);
  const pendingFamily = others.filter((x) => !(data.team[x.id] || []).length);

  const setStatus = (s: Status) => {
    if (m.status === s) return;
    store.updateMember(m.id, { status: s });
    store.log('status_change', 1, { member_id: m.id, ward: m.ward, detail: s || 'unknown' });
    fb.toast(`${m.name}: ${s ? STATUS[s].label : 'status cleared'}.`);
  };
  const info = ([
    ['Phone', m.phone], ['House no.', m.house], ['Street / area', m.street], ['Village / town', m.village], ['Age', m.age], ['To check', m.review],
  ] as [string, string][]).filter((r) => r[1]);

  return (
    <div className="stack detail-pad" style={{ gap: 12 }}>
      <div className="band band--over band--empty" aria-hidden="true" />
      <section className="card profile">
        <div className="profile__top">
          <Avatar name={m.name} size="lg" status={m.status} />
          <div style={{ minWidth: 0 }}><h2>{m.name}</h2>{relText(m) && <p>{relText(m)}</p>}</div>
        </div>
        <div className="row"><StatusBadge s={m.status} /><WardBadge w={m.ward} />{m.review && <span className="badge badge--review">To check</span>}</div>
        <TeamLine list={team} me={app.email} />
      </section>

      <section className="card">
        <h3 className="section-title">Voter status</h3>
        <div className="status-seg" role="group" aria-label="Voter status">
          {([['not_registered', 'Not registered'], ['registered', 'Registered'], ['', 'Unknown']] as [Status, string][]).map(([k, l]) => (
            <button key={k || 'u'} className={'is-' + (k || 'unknown')} aria-pressed={m.status === k} onClick={() => setStatus(k)}>{l}</button>
          ))}
        </div>
      </section>

      <section className="card">
        <h3 className="section-title">Details</h3>
        <div className="kv">{info.map(([k, v]) => <div key={k} className="kv__row"><span>{k}</span><b>{v}</b></div>)}</div>
      </section>

      <Polling m={m} />

      {others.length > 0 && (
        <section className="card">
          <h3 className="section-title">Family in the same house</h3>
          <p className="muted" style={{ margin: 0 }}>{family.length} votes in this house{family.filter((x) => x.status === 'registered').length ? ` · ${family.filter((x) => x.status === 'registered').length} registered` : ''}{family.filter((x) => x.status === 'not_registered').length ? ` · ${family.filter((x) => x.status === 'not_registered').length} not registered` : ''}</p>
          {others.map((x) => (
            <button key={x.id} className="family__row" onClick={() => nav.openMember(x.id, family.map((f) => f.id))}>
              <Avatar name={x.name} size="sm" status={x.status} />
              <span style={{ flex: 1, minWidth: 0 }}><b style={{ display: 'block' }}>{x.name}</b><span className="muted family__rel">{relText(x) || x.street}</span><StatusBadge s={x.status} /><TeamLine list={data.team[x.id] || []} me={app.email} /></span>
              <Icon n="fwd" s={18} />
            </button>
          ))}
          {pendingFamily.length > 0 && (
            <button className="btn btn--secondary btn--block viewer-hide" style={{ marginTop: 10 }} onClick={() => { pendingFamily.forEach((x) => store.recordContact('call', x, { family: true })); fb.toast(`Marked ${pendingFamily.length} more as contacted.`); }}>
              <Icon n="check" s={18} w={2.6} />Spoke to family: mark {pendingFamily.length} more
            </button>
          )}
        </section>
      )}

      <section className="card">
        <h3 className="section-title">Contacted by the team</h3>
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
      <h3 className="section-title"><span>Polling station</span>{has && !edit && <button className="btn btn--ghost viewer-hide" onClick={() => setEdit(true)}>Edit</button>}</h3>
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
