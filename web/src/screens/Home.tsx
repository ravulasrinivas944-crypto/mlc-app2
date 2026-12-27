import { useMemo, useState } from 'react';
import { useFeedback } from '../ui/feedback';
import { useApp, useAreaData } from '../app/context';
import { areaById } from '../lib/areas';
import { searchList } from '../lib/search';
import { fmt, relText, wardLabel } from '../lib/text';
import { nav } from '../nav/nav';
import { presetList } from './MemberList';
import { SectionSwitch } from './Mla';
import { Icon } from '../ui/Icon';
import { Avatar, Empty, SearchBox, Skeleton, StatusBadge, useCountUp, WardBadge } from '../ui/parts';

const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; };

let sortByLeft = false; // remembered while the app is open

export function Home({ setFilter, searchRef }: { setFilter: (f: string) => void; searchRef: React.RefObject<HTMLInputElement> }) {
  const data = useAreaData(), app = useApp(), area = areaById(app.area), villages = area.unit === 'Village';
  const [q, setQ] = useState('');
  const [mostLeft, setMostLeft] = useState(sortByLeft);
  const c = useMemo(() => {
    const total: Record<string, number> = {}, todo: Record<string, number> = {}, reg: Record<string, number> = {};
    let not = 0, regd = 0, next = 0; // next: not registered and nobody in the team has contacted them yet
    for (const m of data.members) {
      total[m.ward] = (total[m.ward] || 0) + 1;
      if (m.status === 'not_registered') { todo[m.ward] = (todo[m.ward] || 0) + 1; not++; if (!data.team[m.id]?.length) next++; }
      else if (m.status === 'registered') { reg[m.ward] = (reg[m.ward] || 0) + 1; regd++; }
    }
    const team = data.members.reduce((n, m) => n + (data.team[m.id]?.length ? 1 : 0), 0); // contacted, in this area
    return { total, todo, reg, not, regd, team, next };
  }, [data.members, data.team]);
  const hits = useMemo(() => (q.trim() ? searchList(data.members, q) : []), [data.members, q]);
  const loading = data.phase !== 'ready';
  const n = data.members.length, unknown = n - c.regd - c.not;
  const pct = useCountUp(n ? Math.round((c.regd * 100) / n) : 0);
  const num = (v: number) => (loading ? '–' : fmt(v));
  const show = (f: string, onlyNew = false) => { presetList('all', { onlyNew }); setFilter(f); nav.tab('all'); };
  const units = mostLeft ? [...area.units].sort((a, b) => (c.todo[b] || 0) - (c.todo[a] || 0)) : area.units;
  const fb = useFeedback();
  const mic = () => {
    if (!Speech) return;
    try {
      const r = new Speech(); r.lang = 'en-IN';
      r.onresult = (e) => setQ(e.results[0][0].transcript);
      r.onerror = (e) => fb.toast(e.error === 'not-allowed' ? 'Allow microphone access to search by voice.' : 'Voice search did not work. Please type the name.', true);
      r.start();
      fb.toast('Listening… say the name');
    } catch { fb.toast('Voice search is not available on this phone. Please type the name.', true); }
  };

  return (
    <div className="stack" style={{ gap: 12 }}>
      <div className={'band' + (q.trim() ? '' : ' band--over')}>
        {!app.isViewer && <SectionSwitch on="mlc" />}
        <header className="greet">
          <p>{greeting()}, {app.name} 🙏</p>
          <button className="greet__area" aria-label={`${area.name}. Change area`} onClick={() => nav.go('area')}><h1>{area.name}</h1><span>Change<Icon n="down" s={16} w={2.6} /></span></button>
        </header>
        <SearchBox value={q} onChange={setQ} placeholder="Name, house no. or phone" inputRef={searchRef} onMic={Speech ? mic : undefined} />
      </div>

      {q.trim() ? (
        hits.length ? (
          <div className="card rows">
            {hits.length > 100 && <p className="faint" style={{ padding: '12px 16px 0', margin: 0 }}>Showing the first 100 of {fmt(hits.length)} matches</p>}
            {hits.slice(0, 100).map((m) => (
              <button key={m.id} className="result" onClick={() => nav.openMember(m.id, hits.slice(0, 100).map((x) => x.id))}>
                <Avatar name={m.name} size="sm" status={m.status} />
                <span className="result__text"><b>{m.name}</b><small>{[relText(m), m.street, m.phone].filter(Boolean).join(' · ')}</small></span>
                <span className="stack" style={{ gap: 4, alignItems: 'flex-end' }}><WardBadge w={m.ward} /><StatusBadge s={m.status} /></span>
              </button>
            ))}
          </div>
        ) : <Empty icon="search" title="No members found">Nothing matches “{q.trim()}”. Try fewer words or a house number.</Empty>
      ) : (
        <>
          <section className="card progress-card" aria-label="Summary">
            <div className="progress-card__top">
              <span className="progress-card__pct">{loading ? '–' : pct + '%'}</span>
              <span className="progress-card__of"><b>{num(c.regd)} of {num(n)}</b>members are registered</span>
            </div>
            <div className="split" aria-hidden="true">
              {([['registered', c.regd], ['not_registered', c.not], ['unknown', unknown]] as const).map(([k, v]) => v > 0 && <i key={k} className={'is-' + k} style={{ width: (v * 100) / n + '%' }} />)}
            </div>
            <div className="keys">
              {([['registered', 'Registered', c.regd], ['not_registered', 'Not registered', c.not], ['unknown', 'Unknown', unknown]] as const).map(([k, l, v]) => (
                <button key={k} className={'key key--' + k} onClick={() => show(k === 'unknown' ? '' : k)}><b>{num(v)}</b><small><i />{l}</small></button>
              ))}
            </div>
            {!loading && c.next > 0 && (
              <button className="btn btn--primary btn--lg btn--block viewer-hide" onClick={() => show('not_registered', true)}>
                <Icon n="phone" s={23} /><span className="btn__two">Start contacting<small>{fmt(c.next)} voters nobody has contacted</small></span>
              </button>
            )}
            {c.team > 0 && <p className="muted" style={{ marginTop: 12, textAlign: 'center' }}>{fmt(c.team)} already contacted by the team</p>}
          </section>

          {(app.isAdmin || (!app.isViewer && !app.common && !app.register)) && (
            <div className="card rows">
              {app.isAdmin && <button className="rowlink" onClick={() => nav.tab('reports')}><Icon n="chart" s={23} /><span><b>Today's report</b><small>Contacts, team work, ward progress</small></span><Icon n="fwd" s={18} /></button>}
              {!app.isViewer && !app.common && !app.register && <button className="rowlink" onClick={() => nav.tab('messages')}><Icon n="msg" s={23} /><span><b>Write your messages</b><small>So WhatsApp opens with the text ready</small></span><Icon n="fwd" s={18} /></button>}
            </div>
          )}
          <div className="stack">
            <div className="row ward-head" style={{ justifyContent: 'space-between' }}>
              <h2>{area.unit}s</h2>
              <button className="chip chip--toggle" aria-pressed={mostLeft} onClick={() => { sortByLeft = !mostLeft; setMostLeft(sortByLeft); }}><Icon n="sort" s={16} w={2.3} />Most left first</button>
            </div>
            <div className={'ward-grid' + (villages ? ' ward-grid--names' : '')}>
              {loading ? Array.from({ length: 16 }, (_, i) => <Skeleton key={i} h={98} r={16} />) : units.map((w) => {
                const total = c.total[w] || 0, reg = c.reg[w] || 0, todo = c.todo[w] || 0;
                const [text, cls] = !total ? ['Empty', ''] : todo ? [fmt(todo) + ' left', ' is-todo'] : reg === total ? ['All done', ' is-done'] : ['0 left', ''];
                return (
                  <button key={w} className={'ward' + (total ? '' : ' is-empty')} onClick={() => nav.go('ward', { ward: w })} aria-label={`${wardLabel(w)}: ${total} members, ${reg} registered, ${todo} not registered`}>
                    <span className={'ward__no' + (villages ? ' ward__no--name' : w === 'mixed' ? ' ward__no--sm' : '')}>{w === 'mixed' ? 'Mixed' : w}</span>
                    <span className={'ward__left' + cls}>{text}</span>
                    {total > 0 && <span className="ward__bar"><i style={{ width: (reg * 100) / total + '%' }} /></span>}
                  </button>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

interface SpeechRec { lang: string; onresult: (e: { results: { [k: number]: { [k: number]: { transcript: string } } } }) => void; onerror: (e: { error: string }) => void; start: () => void }
/* Voice search only where the phone's browser supports it (the APK's built-in browser usually does not): no mic button otherwise */
const Speech = ((w) => w.SpeechRecognition || w.webkitSpeechRecognition)(window as unknown as { SpeechRecognition?: new () => SpeechRec; webkitSpeechRecognition?: new () => SpeechRec });
