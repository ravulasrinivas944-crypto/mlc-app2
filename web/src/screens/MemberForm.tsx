import { useState } from 'react';
import { useApp, useData } from '../app/context';
import { areaById, areaOf } from '../lib/areas';
import { sameMember } from '../lib/csv';
import { RELS, STATUS, validPhone, wardLabel } from '../lib/text';
import type { Member, Status } from '../lib/types';
import { nav } from '../nav/nav';
import { store } from '../sync/store';
import { useFeedback } from '../ui/feedback';

type Draft = Omit<Member, 'id' | 'updatedAt'> & { id?: string };
const blank = (ward: string, village: string): Draft => ({ ward, name: '', relType: 'F', relName: '', house: '', street: '', phone: '', village, age: '', review: '', status: '', psNo: '', psName: '', serial: '' });

export function MemberForm({ editId, ward }: { editId: string; ward: string }) {
  const data = useData(), app = useApp(), fb = useFeedback();
  const existing = editId ? data.byId.get(editId) : undefined;
  // the ward list follows the member's area (a new member gets the area this phone works on)
  const area = areaById(existing ? areaOf(existing.ward) : app.area);
  const [f, setF] = useState<Draft>(() => (existing ? { ...existing } : blank(ward, area.unit === 'Ward' ? 'Nalgonda' : '')));
  const [err, setErr] = useState<Record<string, string>>({});
  const set = (k: keyof Draft) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  function submit() {
    const e: Record<string, string> = {};
    if (!f.ward) e.ward = area.unit === 'Ward' ? 'Choose a ward or Mixed Data.' : 'Choose a village.';
    if (!f.name.trim()) e.name = 'Enter the member name.';
    if (f.phone && !validPhone(f.phone)) e.phone = 'Enter a valid 10-digit mobile number starting with 6 to 9.';
    const m = { ...f, name: f.name.trim() };
    if (!Object.keys(e).length && data.members.some((x) => sameMember(x, { ...m, id: f.id }))) e.name = 'This member already exists in ' + wardLabel(m.ward) + '.';
    setErr(e);
    if (Object.keys(e).length) return;
    if (existing) { const { id: _id, ...patch } = m; void _id; store.updateMember(existing.id, patch); store.log('member_edit', 1, { member_id: existing.id, ward: m.ward }); fb.toast('Updated ' + m.name + '.'); }
    else { const added = store.addMember(m); store.log('member_add', 1, { member_id: added.id, ward: added.ward }); fb.toast('Added ' + m.name + ' to ' + wardLabel(m.ward) + '.'); }
    nav.back();
  }

  const F = ({ label, k, req, children }: { label: string; k: string; req?: boolean; children: React.ReactNode }) => (
    <label className="field"><span className="field__label">{label}{req && ' *'}</span>{children}{err[k] && <span className="field__error">{err[k]}</span>}</label>
  );
  return (
    <div className="stack detail-pad">
      <section className="card stack" style={{ gap: 16 }}>
      <h3 className="h3">Voter</h3>
      {F({ label: area.unit, k: 'ward', req: true, children: <select className="input" value={f.ward} onChange={set('ward')}><option value="">{area.unit === 'Ward' ? 'Select ward (1 – 48)' : 'Select village'}</option>{area.units.map((w) => <option key={w} value={w}>{wardLabel(w)}</option>)}</select> })}
      {F({ label: 'Name', k: 'name', req: true, children: <input className="input" value={f.name} onChange={set('name')} placeholder="Member name" /> })}
      <div className="field"><span className="field__label">Voter status</span>
        <div className="status-seg" role="group" aria-label="Voter status">
          {([['not_registered', STATUS.not_registered.label], ['registered', STATUS.registered.label], ['', 'Unknown']] as [Status, string][]).map(([k, l]) => <button key={k || 'u'} type="button" className={'is-' + (k || 'unknown')} aria-pressed={f.status === k} onClick={() => setF({ ...f, status: k })}>{l}</button>)}
        </div>
      </div>
      <div className="row" style={{ flexWrap: 'nowrap' }}>
        <div style={{ flex: '0 0 40%' }}>{F({ label: 'Relation', k: 'relType', children: <select className="input" value={f.relType} onChange={set('relType')}>{Object.entries(RELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select> })}</div>
        <div style={{ flex: 1 }}>{F({ label: 'Relation name', k: 'relName', children: <input className="input" value={f.relName} onChange={set('relName')} /> })}</div>
      </div>
      </section>
      <section className="card stack" style={{ gap: 16 }}>
      <h3 className="h3">Phone and address</h3>
      {F({ label: 'Phone', k: 'phone', children: <input className="input" type="tel" inputMode="numeric" value={f.phone} onChange={set('phone')} placeholder="10-digit mobile number" /> })}
      {F({ label: 'House number', k: 'house', children: <input className="input" value={f.house} onChange={set('house')} placeholder="e.g. 4-2-18" /> })}
      {F({ label: 'Street / area', k: 'street', children: <input className="input" value={f.street} onChange={set('street')} /> })}
      {F({ label: 'Village / town', k: 'village', children: <input className="input" value={f.village} onChange={set('village')} /> })}
      </section>
      <section className="card stack" style={{ gap: 16 }}>
      <h3 className="h3">Polling station <span className="muted" style={{ fontWeight: 400 }}>· if known</span></h3>
      <div className="row" style={{ flexWrap: 'nowrap' }}>
        <div style={{ flex: 1 }}>{F({ label: 'Station no.', k: 'psNo', children: <input className="input" inputMode="numeric" value={f.psNo} onChange={set('psNo')} /> })}</div>
        <div style={{ flex: 1 }}>{F({ label: 'Serial no.', k: 'serial', children: <input className="input" inputMode="numeric" value={f.serial} onChange={set('serial')} /> })}</div>
      </div>
      {F({ label: 'Station name', k: 'psName', children: <input className="input" value={f.psName} onChange={set('psName')} /> })}
      </section>
      <div className="sticky-actions"><button className="btn btn--secondary btn--lg" onClick={() => nav.back()}>Cancel</button><button className="btn btn--primary btn--lg grow" onClick={submit}>{existing ? 'Save changes' : 'Add member'}</button></div>
    </div>
  );
}
