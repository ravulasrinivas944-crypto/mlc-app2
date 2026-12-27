import { useState } from 'react';
import { useApp, useData } from '../app/context';
import { duplicateIndex, HEADER_MAP, normStatus, parseCSV, toCSV } from '../lib/csv';
import { ADMIN_EMAIL, ago, fmt, initials, WARDS, wardLabel } from '../lib/text';
import { importMla, readMlaCsv } from '../lib/mla';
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
  async function importMlaText(text: string) {
    const d = readMlaCsv(text);
    if (d.error || !d.voters.length) { setInfo(d.error || 'No voters found in this file.'); return; }
    if (!(await fb.confirm({ title: 'Import MLA voters?', body: `${fmt(d.voters.length)} voters in ${fmt(d.parts.length)} booths.${d.bad ? ` ${fmt(d.bad)} rows cannot be read and will be skipped.` : ''} The MLC members are not changed.`, ok: 'Import' }))) return;
    setBusy(true);
    try { await importMla(d, (n) => setInfo(`Imported ${fmt(n)} of ${fmt(d.voters.length)} MLA voters… keep this screen open`)); setInfo(`Imported ${fmt(d.voters.length)} MLA voters in ${fmt(d.parts.length)} booths.`); }
    catch (e) { setInfo('Import stopped: ' + String((e as Error).message || e) + '. Import the same file again to finish it.'); }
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
    <div className="stack">
      <section className="card row" style={{ gap: 14, flexWrap: 'nowrap' }}>
        <span className="avatar avatar--lg avatar--team" aria-hidden="true">{initials(app.name)}</span>
        <div><h2 className="h3" style={{ fontSize: 22 }}>{app.name}</h2><p className="muted" style={{ overflowWrap: 'anywhere' }}>{app.email}</p></div>
      </section>

      <h3 className="rows__title">This phone</h3>
      <div className="card rows">
        <button className="rowlink" onClick={() => nav.go('area')}><Icon n="pin" s={23} /><span><b>{area.name}</b><small>Change the area you work on</small></span><Icon n="fwd" s={18} /></button>
        <button className="rowlink" disabled={data.syncing} onClick={() => store.sync()}>
          <Icon n={data.online ? 'cloud' : 'cloudOff'} s={23} />
          <span><b>{data.syncing ? 'Updating…' : data.online ? 'Update now' : 'No internet'}</b>
            <small>{!data.online && 'Changes are saved on this phone and sent later. '}{data.pending ? `${data.pending} changes waiting to send. ` : ''}{fmt(data.members.length)} members{data.lastSync ? `, updated ${ago(data.lastSync)}` : ''}</small></span>
        </button>
      </div>

      {app.isAdmin && (
        <>
          <h3 className="rows__title">Admin</h3>
          <div className="card rows">
            <button className="rowlink" onClick={() => nav.tab('reports')}><Icon n="chart" s={23} /><span><b>Reports</b><small>Daily report, team work, ward progress</small></span><Icon n="fwd" s={18} /></button>
            <button className="rowlink" onClick={() => nav.tab('team')}><Icon n="users" s={23} /><span><b>Team members</b><small>Add people, reset passwords, stop access</small></span><Icon n="fwd" s={18} /></button>
            <button className="rowlink" onClick={exportCSV}><Icon n="download" s={23} /><span><b>Download all members</b><small>As a CSV file for Excel</small></span></button>
            <label className="rowlink" aria-disabled={busy} style={{ cursor: 'pointer' }}><Icon n="upload" s={23} /><span><b>{busy ? 'Importing…' : 'Import MLC members'}</b><small>From a CSV file. Members already in the app only get their status updated.</small></span><input type="file" accept=".csv,text/csv" hidden disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) f.text().then(importText); }} /></label>
            <label className="rowlink" aria-disabled={busy} style={{ cursor: 'pointer' }}><Icon n="ballot" s={23} /><span><b>Import MLA voters</b><small>The Assembly voter list, kept apart from the MLC members</small></span><input type="file" accept=".csv,text/csv" hidden disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) f.text().then(importMlaText); }} /></label>
          </div>
          {info && <p className="card" role="status">{info}</p>}
          <details className="card"><summary>Column names for the import file</summary><p className="muted" style={{ marginTop: 8 }}>ward, name, relType, relName, house, street, phone, village, status, psNo, psName, serialNo</p></details>
        </>
      )}

      <div className="card rows">
        <button className="rowlink rowlink--danger" onClick={async () => { if (await fb.confirm({ title: 'Log out?', body: data.pending ? `${data.pending} changes have not been sent yet and will be lost.` : 'Members saved on this phone will be removed.', ok: 'Log out', danger: true })) { await app.logOut(); nav.back(); } }}><Icon n="logout" s={23} /><span><b>Log out</b></span></button>
      </div>
      <p className="muted" style={{ margin: '0 4px' }}>Your calls, SMS and WhatsApp taps are shown to the team, so nobody contacts the same person twice. {ADMIN_EMAIL} can see the activity. Passwords and message text are never recorded.</p>

      <details className="card">
        <summary>Members in each {area.unit.toLowerCase()} of {area.short}</summary>
        <div className="table-wrap"><table className="table"><thead><tr><th>{area.unit}</th><th>Not reg.</th><th>Reg.</th><th>Total</th></tr></thead>
          <tbody>{perWard.map((r) => <tr key={r.w}><td>{wardLabel(r.w)}</td><td>{fmt(r.not)}</td><td>{fmt(r.reg)}</td><td>{fmt(r.total)}</td></tr>)}</tbody></table></div>
      </details>
      <details className="card">
        <summary>About and photo credits</summary>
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
