import { useState } from 'react';
import { useApp, useData } from '../app/context';
import { duplicateIndex, HEADER_MAP, normStatus, parseCSV, toCSV } from '../lib/csv';
import { sb } from '../lib/supabase';
import { ADMIN_EMAIL, ago, fmt, WARDS, wardLabel } from '../lib/text';
import { areaById, THIPPARTHY_VILLAGES } from '../lib/areas';
import type { Member } from '../lib/types';
import { nav } from '../nav/nav';
import { store } from '../sync/store';
import { useFeedback } from '../ui/feedback';
import { Icon } from '../ui/Icon';

export function Settings() {
  const data = useData(), app = useApp(), fb = useFeedback();
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);

  async function importText(text: string) {
    const rows = parseCSV(text);
    if (rows.length < 2) { setInfo('No rows found. The first row must be the column names.'); return; }
    const head = rows[0].map((h) => HEADER_MAP[h.toLowerCase().replace(/[^a-z]/g, '')] || null);
    const ix = duplicateIndex(data.members);
    const add: Partial<Member>[] = [], statusUpd: Record<string, string[]> = {};
    let dup = 0, bad = 0;
    for (const r of rows.slice(1)) {
      const m: Partial<Member> = { relType: 'F', relName: '', house: '', street: '', phone: '', village: '', ward: '', status: '', age: '', review: '', psNo: '', psName: '', serial: '' };
      head.forEach((k, j) => { if (k) (m as Record<string, string>)[k] = (r[j] || '').trim(); });
      // ward: a number, "mixed", or a Thipparthy village name (any capitals)
      const vil = THIPPARTHY_VILLAGES.find((v) => v.toLowerCase() === (m.ward || '').trim().toLowerCase());
      m.ward = vil || (/mixed/i.test(m.ward || '') ? 'mixed' : String(parseInt(m.ward || '', 10) || ''));
      m.phone = (m.phone || '').replace(/\D/g, '').slice(-10);
      m.status = normStatus(m.status || '');
      if (!m.name || !(vil || m.ward === 'mixed' || WARDS.includes(m.ward))) { bad++; continue; }
      const ex = ix.find(m);
      if (ex) { if (m.status && ex.status !== m.status) (statusUpd[m.status] ||= []).push(ex.id); else dup++; continue; }
      add.push(m); ix.add(m as Member);
    }
    const nUpd = Object.values(statusUpd).reduce((s, l) => s + l.length, 0);
    if (!(await fb.confirm({ title: 'Import this file?', body: `${fmt(add.length)} new members, ${fmt(nUpd)} status updates. ${fmt(dup)} duplicates and ${fmt(bad)} invalid rows will be skipped.`, ok: 'Import' }))) return;
    setBusy(true);
    try {
      await store.importRows(add, (n) => setInfo(`Imported ${fmt(n)} of ${fmt(add.length)}… keep this screen open`));
      for (const [s, ids] of Object.entries(statusUpd)) store.updateMany(ids, { status: s as Member['status'] });
      setInfo(`Imported ${fmt(add.length)} new members and updated ${fmt(nUpd)} statuses. Skipped ${fmt(dup)} duplicates and ${fmt(bad)} invalid rows.`);
    } catch (e) { setInfo('Import stopped: ' + String((e as Error).message || e) + '. Rows imported before the error are saved.'); }
    setBusy(false);
  }
  function exportCSV() {
    const blob = new Blob([toCSV(data.members)], { type: 'text/csv' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'mlc-members-' + new Date().toISOString().slice(0, 10) + '.csv'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  const area = areaById(app.area);
  const perWard = area.units.map((w) => { const l = data.members.filter((m) => m.ward === w); return { w, total: l.length, not: l.filter((m) => m.status === 'not_registered').length, reg: l.filter((m) => m.status === 'registered').length }; });

  return (
    <div className="stack" style={{ gap: 16 }}>
      <section className="card stack">
        <h3 className="h3">Sync</h3>
        <div className="row"><Icon n={data.online ? 'cloud' : 'cloudOff'} s={20} /><span className="grow">{data.online ? 'Online' : 'Offline – changes are saved on this phone and sent later'}</span></div>
        <p className="muted" style={{ margin: 0 }}>
          {fmt(data.members.length)} members on this phone{data.lastSync ? ` · updated ${ago(data.lastSync)}` : ''}{data.pending ? ` · ${data.pending} changes waiting to send` : ''}.
        </p>
        <button className="btn btn--secondary" disabled={data.syncing} onClick={() => store.sync()}><Icon n="cloud" s={18} />{data.syncing ? 'Updating…' : 'Update now'}</button>
      </section>

      {app.isAdmin && (
        <>
          <button className="nudge" onClick={() => nav.tab('reports')}><span className="nudge__icon"><Icon n="chart" s={20} /></span><span><b>Reports & analytics</b><span className="faint">Daily report, team work, ward progress</span></span><Icon n="fwd" s={18} /></button>
          <button className="nudge" onClick={() => nav.tab('team')}><span className="nudge__icon"><Icon n="users" s={20} /></span><span><b>Team members</b><span className="faint">Add people, reset passwords, disable access</span></span><Icon n="fwd" s={18} /></button>
          <section className="card stack">
            <h3 className="h3">Import & export</h3>
            <p className="muted" style={{ margin: 0 }}>CSV columns: ward, name, relType, relName, house, street, phone, village, status, psNo, psName, serialNo. Members already in the app only get their status updated.</p>
            <label className="btn btn--secondary" aria-disabled={busy}><Icon n="upload" s={18} />Import CSV file<input type="file" accept=".csv,text/csv" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) f.text().then(importText); }} /></label>
            <button className="btn btn--secondary" onClick={exportCSV}>Download all members (CSV)</button>
            {info && <p className="muted" style={{ margin: 0 }}>{info}</p>}
          </section>
        </>
      )}

      <section className="card stack">
        <h3 className="h3">Area</h3>
        <div className="row"><Icon n="pin" s={20} /><span className="grow">This phone works on <b>{area.name}</b></span><button className="btn btn--secondary" onClick={() => nav.go('area')}>Change</button></div>
      </section>

      <section className="card stack">
        <h3 className="h3">Account</h3>
        <p className="muted" style={{ margin: 0 }}>Signed in as {app.email}. Call/SMS/WhatsApp taps are shown to the team so nobody contacts the same person twice. Activity is visible to {ADMIN_EMAIL}. Passwords and message text are never recorded.</p>
        <button className="btn btn--danger" onClick={async () => { if (await fb.confirm({ title: 'Log out?', body: data.pending ? `${data.pending} changes have not been sent yet and will be lost.` : 'Members saved on this phone will be removed.', ok: 'Log out', danger: true })) { await store.signOutAndForget(); await sb.auth.signOut(); nav.back(); } }}><Icon n="logout" s={18} />Log out</button>
      </section>

      <section className="card">
        <h3 className="h3" style={{ marginBottom: 8 }}>Members per {area.unit.toLowerCase()} · {area.short}</h3>
        <div className="table-wrap"><table className="table"><thead><tr><th>Ward</th><th>Not reg.</th><th>Reg.</th><th>Total</th></tr></thead>
          <tbody>{perWard.map((r) => <tr key={r.w}><td>{wardLabel(r.w)}</td><td>{fmt(r.not)}</td><td>{fmt(r.reg)}</td><td>{fmt(r.total)}</td></tr>)}</tbody></table></div>
      </section>
      <details className="card">
        <summary style={{ cursor: 'pointer', fontWeight: 600 }}>About & photo credits</summary>
        <ul className="muted" style={{ margin: '10px 0 0', paddingLeft: 18, lineHeight: 1.7 }}>
          <li>Kakatiya Kala Thoranam, Warangal: Kavali Chandrakanth KCK, <a href="https://commons.wikimedia.org/wiki/File:Front_View_of_Kakatiya_Kala_Toranam_at_Warangal_Fort.jpg" target="_blank" rel="noopener">CC BY-SA 4.0</a></li>
          <li>Khammam Fort entrance: iMahesh, <a href="https://commons.wikimedia.org/wiki/File:Entrance_arch_of_Khammam_fort.jpg" target="_blank" rel="noopener">CC BY-SA 4.0</a></li>
          <li>Nagarjuna Sagar Dam, Nalgonda: Avsnarayan, <a href="https://commons.wikimedia.org/wiki/File:Nagarjuna_Sagar_Dam.jpg" target="_blank" rel="noopener">CC BY 3.0</a></li>
          <li>K. Chandrashekar Rao portrait: photo supplied by the team, background replaced for this app</li>
          <li>Monument photos are colour-tinted and cropped for this app; the tinted versions are shared under the same licences.</li>
        </ul>
      </details>
      <p className="faint" style={{ textAlign: 'center' }}>MLC Connect v2</p>
    </div>
  );
}
