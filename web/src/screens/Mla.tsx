/* The MLA section: booths of the constituency and the voters of one booth. Everyone here is a registered voter, so there is no
   status, and nothing here touches the MLC members. */
import { useEffect, useMemo, useState } from 'react';
import { useApp } from '../app/context';
import { byHouse, filterParts, filterVoters, loadParts, loadVoters, savedParts, savedVoters, searchVoters, setPhone, ALL_BOOTHS, SEARCH_MAX, SEARCH_MIN, type MlaPart, type MlaVoter } from '../lib/mla';
import { fmt, RELS, tenDigits, validPhone, waNumber } from '../lib/text';
import { nav } from '../nav/nav';
import { isNetworkError } from '../sync/merge';
import { useFeedback } from '../ui/feedback';
import { Icon, WhatsAppIcon } from '../ui/Icon';
import { Empty, SearchBox, Skeleton } from '../ui/parts';

/** MLC | MLA, at the top of both sections. */
export function SectionSwitch({ on }: { on: 'mlc' | 'mla' }) {
  return (
    <div className="switch" role="group" aria-label="Which voters">
      <button aria-pressed={on === 'mlc'} onClick={() => on === 'mla' && nav.back()}>MLC voters</button>
      <button aria-pressed={on === 'mla'} onClick={() => on === 'mlc' && nav.go('mla', { ward: '' })}>MLA voters</button>
    </div>
  );
}

/** The copy saved on the phone first, then the server's. */
function useSaved<T>(key: string, saved: () => Promise<T[] | undefined>, load: () => Promise<T[]>) {
  const [s, setS] = useState<{ list: T[] | null; error: string; try: number }>({ list: null, error: '', try: 0 });
  useEffect(() => {
    let gone = false, fresh = false;
    saved().then((l) => { if (!gone && !fresh && l?.length) setS((x) => ({ ...x, list: l })); });
    load().then((l) => { fresh = true; if (!gone) setS((x) => ({ ...x, list: l, error: '' })); })
      .catch((e) => { if (!gone) setS((x) => ({ ...x, error: isNetworkError(e) || !navigator.onLine ? 'No internet connection.' : 'Could not load: ' + String(e.message || e) })); });
    return () => { gone = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, s.try]);
  return { ...s, retry: () => setS((x) => ({ ...x, error: '', try: x.try + 1 })) };
}
const Failed = ({ text, retry }: { text: string; retry: () => void }) => <Empty icon="cloudOff" title={text} action={<button className="btn btn--primary" onClick={retry}>Try again</button>}>Booths you opened earlier also work without internet.</Empty>;

const GENDER: Record<string, string> = { M: 'Male', F: 'Female', T: 'Third gender' };
/** Call and WhatsApp for a voter whose number the team has, or the button to add it. */
function VoterActions({ v, onPhone }: { v: MlaVoter; onPhone: (v: MlaVoter) => void }) {
  if (!v.phone) return <div className="voter__actions"><button className="btn btn--tonal" onClick={() => onPhone(v)}><Icon n="plus" s={19} w={2.4} />Add phone number</button></div>;
  return (
    <div className="voter__actions">
      <a className="btn btn--primary grow" href={'tel:' + v.phone} aria-label={'Call ' + v.name}><Icon n="phone" s={20} />Call</a>
      <a className="btn btn--whatsapp grow" href={'https://wa.me/' + waNumber(v.phone)} target="_blank" rel="noopener" aria-label={'WhatsApp ' + v.name}><WhatsAppIcon s={21} />WhatsApp</a>
      <button className="btn btn--secondary btn--icon" aria-label={'Change phone number of ' + v.name} onClick={() => onPhone(v)}><Icon n="edit" s={20} /></button>
    </div>
  );
}
function VoterRow({ v, booth, onOpen, onPhone }: { v: MlaVoter; booth?: boolean; onOpen?: () => void; onPhone?: (v: MlaVoter) => void }) {
  const body = (
    <>
      <span className="voter__no">{v.serial}</span>
      <span className="voter__text">
        <b>{v.name}</b>
        {v.rel_name && <span>{[RELS[v.rel_type], v.rel_name].filter(Boolean).join(': ')}</span>}
        <span>{[v.house && 'H.No. ' + v.house, v.age && v.age + ' yrs', GENDER[v.gender]].filter(Boolean).join(' · ')}</span>
        <small>{booth && <span className="badge badge--brand">Booth {v.part_no}</span>}{v.epic && <span className="badge">ID {v.epic}</span>}{v.phone && <span className="badge">{v.phone}</span>}</small>
        {onPhone && <VoterActions v={v} onPhone={onPhone} />}
      </span>
      {onOpen && <Icon n="fwd" s={18} />}
    </>
  );
  return onOpen ? <button className="voter" onClick={onOpen}>{body}</button> : <div className="voter">{body}</div>;
}

let homeQuery = ''; // kept while a booth is open, so Back returns to the same search
let openWith = ''; // a voter found from the first screen: the booth opens on that person

export function MlaHome() {
  const app = useApp();
  const parts = useSaved<MlaPart>('parts', savedParts, loadParts);
  const [q, setQ] = useState(homeQuery); homeQuery = q;
  const [found, setFound] = useState<{ q: string; list: MlaVoter[]; error: string } | null>(null);
  const text = q.trim(), ask = text.length >= SEARCH_MIN;
  const search = (t: string, gone: () => boolean) => searchVoters(t).then((list) => { if (!gone()) setFound({ q: t, list, error: '' }); })
    .catch((e) => { if (!gone()) setFound({ q: t, list: [], error: isNetworkError(e) || !navigator.onLine ? 'Searching all booths needs internet.' : 'Search did not work. Try again.' }); });
  useEffect(() => { // half a second after the last letter
    if (!ask) { setFound(null); return; }
    let gone = false; const t = setTimeout(() => search(text, () => gone), 500);
    return () => { gone = true; clearTimeout(t); };
  }, [text, ask]);
  const list = parts.list || [], shown = useMemo(() => filterParts(parts.list || [], text), [parts.list, text]);
  const sum = list.reduce((s, p) => ({ v: s.v + p.voters, m: s.m + p.male, f: s.f + p.female, p: s.p + (p.phones || 0) }), { v: 0, m: 0, f: 0, p: 0 });
  const open = (part: number, query = '') => { openWith = query; nav.go('mlapart', { ward: String(part) }); };

  return (
    <div className="stack">
      <div className={'band' + (text || !list.length ? '' : ' band--over')}>
        <SectionSwitch on="mla" />
        <div className="greet" style={{ margin: '14px 0' }}><h1>Nalgonda</h1><p>MLA constituency 92 · all registered voters</p></div>
        <SearchBox value={q} onChange={setQ} placeholder="Name, voter ID or booth" />
      </div>
      {!list.length ? (
        parts.error ? <Failed text={parts.error} retry={parts.retry} />
          : !parts.list ? <><Skeleton h={120} r={20} /><Skeleton h={72} r={20} /><Skeleton h={72} r={20} /></>
          : <Empty icon="ballot" title="The MLA voter list is not added yet">{app.isAdmin ? 'Add it from Settings, “Import MLA voters”.' : 'The admin will add it soon.'}</Empty>
      ) : (
        <>
          {!text && (
            <section className="card progress-card" aria-label="Summary">
              <div className="mla-total"><b>{fmt(sum.v)}</b><span>voters in {fmt(list.length)} {list.length < ALL_BOOTHS ? `of ${ALL_BOOTHS} booths` : 'booths'}</span></div>
              <div className="split" aria-hidden="true"><i className="is-female" style={{ width: (sum.f * 100) / sum.v + '%' }} /><i className="is-male" style={{ width: (sum.m * 100) / sum.v + '%' }} /></div>
              <div className="mla-keys"><span className="key--female"><i />Women <b>{fmt(sum.f)}</b></span><span className="key--male"><i />Men <b>{fmt(sum.m)}</b></span></div>
              <p className="mla-phones"><Icon n="phone" s={19} />{sum.p ? <span><b>{fmt(sum.p)}</b> phone {sum.p === 1 ? 'number' : 'numbers'} collected</span> : 'No phone numbers collected yet'}</p>
            </section>
          )}
          {ask && (
            <>
              <h2 className="rows__title">Voters</h2>
              {found?.q !== text ? <Skeleton h={96} r={20} />
                : found.error ? <div className="card stack"><span>{found.error}</span><button className="btn btn--secondary" onClick={() => { setFound(null); search(text, () => homeQuery.trim() !== text); }}>Try again</button></div>
                : found.list.length ? <div className="card rows">{found.list.map((v) => <VoterRow key={v.part_no + '-' + v.serial} v={v} booth onOpen={() => open(v.part_no, v.epic || v.name)} />)}</div>
                : <p className="card">No voter matches “{text}”.</p>}
              {found?.q === text && found.list.length === SEARCH_MAX && <p className="muted" style={{ margin: '0 4px' }}>Showing the first {SEARCH_MAX}. Type more of the name to find the person.</p>}
            </>
          )}
          {(shown.length > 0 || !ask) && <h2 className="rows__title">{text ? 'Booths' : 'Choose a booth'}</h2>}
          {shown.length > 0 && (
            <div className="card rows">
              {shown.map((p) => (
                <button key={p.part_no} className="rowlink" onClick={() => open(p.part_no)} aria-label={`Booth ${p.part_no}, ${p.name}, ${p.voters} voters`}>
                  <span className="booth-no">{p.part_no}</span><span><b>{p.name || 'Booth ' + p.part_no}</b><small>{fmt(p.voters)} voters{p.phones ? ` · ${fmt(p.phones)} ${p.phones === 1 ? 'phone' : 'phones'}` : ''}</small></span><Icon n="fwd" s={18} />
                </button>
              ))}
            </div>
          )}
          {!ask && !shown.length && <p className="card">Type at least {SEARCH_MIN} letters to search all voters.</p>}
        </>
      )}
    </div>
  );
}

const SHOW = 150;
export function MlaBooth({ part }: { part: number }) {
  const [name, setName] = useState('');
  useEffect(() => { savedParts().then((l) => setName(l?.find((p) => p.part_no === part)?.name || '')); }, [part]);
  const loaded = useSaved<MlaVoter>('part' + part, () => savedVoters(part), () => loadVoters(part));
  const fb = useFeedback();
  const [phones, setPhones] = useState<Record<number, string>>({}); // changed on this screen
  const voters = useMemo(() => ({ ...loaded, list: loaded.list && loaded.list.map((v) => (v.serial in phones ? { ...v, phone: phones[v.serial] } : v)) }), [loaded.list, loaded.error, phones]); // eslint-disable-line react-hooks/exhaustive-deps
  async function askPhone(v: MlaVoter, typed = v.phone || '', body?: string) {
    const t = await fb.prompt({ title: v.name, body, label: 'Phone number (10 digits)', value: typed, tel: true });
    if (t === null || (t.trim() === (v.phone || '') && !body)) return;
    const n = t.trim() ? tenDigits(t) : '';
    if (n ? !validPhone(n) : !v.phone) { void askPhone(v, t, 'Enter a valid 10-digit mobile number starting with 6 to 9.'); return; }
    try { await setPhone(v, n); setPhones((p) => ({ ...p, [v.serial]: n })); fb.toast(n ? 'Phone number saved' : 'Phone number removed'); }
    catch (e) { void askPhone(v, t, isNetworkError(e) || !navigator.onLine ? 'No internet, so the number is not saved yet. Try again when there is signal.' : 'The number was not saved: ' + String((e as Error).message || e)); }
  }
  const [q, setQ] = useState(openWith);
  useEffect(() => { openWith = ''; }, []);
  const [houses, setHouses] = useState(false);
  const [limit, setLimit] = useState(SHOW);
  const list = useMemo(() => filterVoters(voters.list || [], q), [voters.list, q]);
  const groups = useMemo(() => (houses ? byHouse(list) : []), [houses, list]);
  const n = houses ? groups.length : list.length;
  return (
    <div className="stack">
      <div className="band band--sticky"><SearchBox value={q} onChange={(v) => { setQ(v); setLimit(SHOW); }} placeholder="Name, house or voter ID" /></div>
      {name && <p style={{ fontWeight: 650 }}>{name}</p>}
      {!voters.list ? (voters.error ? <Failed text={voters.error} retry={voters.retry} /> : <><Skeleton h={96} r={20} /><Skeleton h={96} r={20} /><Skeleton h={96} r={20} /></>) : (
        <>
          <div className="row list-tools">
            <p role="status">{fmt(list.length)} {list.length === 1 ? 'voter' : 'voters'}{houses ? ` · ${fmt(groups.length)} ${groups.length === 1 ? 'house' : 'houses'}` : ''}</p>
            <button className="chip chip--toggle" aria-pressed={houses} onClick={() => { setHouses(!houses); setLimit(SHOW); }}>Families</button>
          </div>
          {!list.length ? <Empty icon="search" title="No voter found here">Try fewer letters, or search all booths from the previous screen.</Empty>
            : houses ? groups.slice(0, limit).map((g) => (
              <section key={g.voters[0].serial} className="card rows"><h3 className="house-title"><Icon n="house" s={22} />{g.house ? 'H.No. ' + g.house : 'No house number'}<span className="badge">{g.voters.length} {g.voters.length > 1 ? 'votes' : 'vote'}</span></h3>{g.voters.map((v) => <VoterRow key={v.serial} v={v} onPhone={askPhone} />)}</section>
            )) : <div className="card rows">{list.slice(0, limit).map((v) => <VoterRow key={v.serial} v={v} onPhone={askPhone} />)}</div>}
          {n > limit && <button className="btn btn--secondary btn--block" onClick={() => setLimit(limit + SHOW)}>Show more ({fmt(n - limit)} left)</button>}
        </>
      )}
    </div>
  );
}
