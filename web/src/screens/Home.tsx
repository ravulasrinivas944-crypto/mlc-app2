import { useMemo, useState } from 'react';
import { useFeedback } from '../ui/feedback';
import { useApp, useAreaData } from '../app/context';
import { areaById } from '../lib/areas';
import { searchList } from '../lib/search';
import { fmt, relText, wardLabel } from '../lib/text';
import { nav } from '../nav/nav';
import { Icon } from '../ui/Icon';
import { Avatar, Empty, Ring, SearchBox, Skeleton, StatusBadge, useCountUp, WardBadge } from '../ui/parts';

const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; };

export function Home({ setFilter, searchRef }: { setFilter: (f: string) => void; searchRef: React.RefObject<HTMLInputElement> }) {
  const data = useAreaData(), app = useApp(), area = areaById(app.area), villages = area.unit === 'Village';
  const [q, setQ] = useState('');
  const c = useMemo(() => {
    const total: Record<string, number> = {}, todo: Record<string, number> = {}, reg: Record<string, number> = {};
    let not = 0, regd = 0;
    for (const m of data.members) {
      total[m.ward] = (total[m.ward] || 0) + 1;
      if (m.status === 'not_registered') { todo[m.ward] = (todo[m.ward] || 0) + 1; not++; }
      else if (m.status === 'registered') { reg[m.ward] = (reg[m.ward] || 0) + 1; regd++; }
    }
    const team = data.members.reduce((n, m) => n + (data.team[m.id]?.length ? 1 : 0), 0); // contacted, in this area
    return { total, todo, reg, not, regd, team };
  }, [data.members, data.team]);
  const hits = useMemo(() => (q.trim() ? searchList(data.members, q) : []), [data.members, q]);
  const loading = data.phase !== 'ready';
  const nMembers = useCountUp(data.members.length), nReg = useCountUp(c.regd), nNot = useCountUp(c.not), nTeam = useCountUp(c.team);
  const pct = data.members.length ? Math.round((c.regd * 100) / data.members.length) : 0;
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
    <div className="stack stagger" style={{ gap: 14 }}>
      <header className="greet">
        <p>{greeting()}, {app.name} 🙏</p>
        <h1>{area.name}</h1>
        <button className="area-switch" onClick={() => nav.go('area')}><Icon n="pin" s={14} />Change area</button>
      </header>

      <section className="hero" aria-label="Summary">
        <div className="hero__top">
          <div>
            <p className="hero__label">Registered voters</p>
            <p className="hero__big">{loading ? '–' : fmt(nReg)}</p>
            <p className="hero__sub">of {loading ? '–' : fmt(nMembers)} members in the app</p>
          </div>
          <Ring pct={loading ? 0 : pct} label="done" />
        </div>
        <div className="stats">
          <button className="stat stat--warn" onClick={() => { setFilter('not_registered'); nav.tab('all'); }}><b>{loading ? '–' : fmt(nNot)}</b><small>Not registered</small></button>
          <button className="stat stat--ok" onClick={() => { setFilter('registered'); nav.tab('all'); }}><b>{loading ? '–' : fmt(nReg)}</b><small>Registered</small></button>
          <div className="stat"><b>{fmt(nTeam)}</b><small>Contacted by team</small></div>
        </div>
      </section>

      <SearchBox value={q} onChange={setQ} placeholder="Name, house no. or phone" inputRef={searchRef} onMic={Speech ? mic : undefined} />

      {q.trim() ? (
        hits.length ? (
          <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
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
          {app.isAdmin && (
            <button className="nudge" onClick={() => nav.tab('reports')}>
              <span className="nudge__icon"><Icon n="chart" s={20} /></span><span><b>Today's report</b><span className="faint">Contacts, team work and ward progress</span></span><Icon n="fwd" s={18} />
            </button>
          )}
          {!app.common && !app.register && (
            <button className="nudge viewer-hide" onClick={() => nav.tab('messages')}>
              <span className="nudge__icon"><Icon n="msg" s={20} /></span><span><b>Set up your messages</b><span className="faint">Write the thank-you and “please register” messages first</span></span><Icon n="fwd" s={18} />
            </button>
          )}
          <div>
            <h2 className="section-title"><span>{area.unit}s</span><span className="legend"><span><i style={{ background: 'var(--ok)' }} />registered</span><span><i style={{ background: 'var(--warn)' }} />to register</span></span></h2>
            <div className={'ward-grid' + (villages ? ' ward-grid--names' : '')}>
              {loading ? Array.from({ length: 16 }, (_, i) => <Skeleton key={i} h={92} r={20} />) : area.units.map((w) => {
                const total = c.total[w] || 0, reg = c.reg[w] || 0;
                return (
                  <button key={w} className="ward" onClick={() => nav.go('ward', { ward: w })} aria-label={`${wardLabel(w)}: ${total} members, ${reg} registered, ${c.todo[w] || 0} not registered`}>
                    {c.todo[w] > 0 && <span className="ward__todo">{c.todo[w]}</span>}
                    <span className={'ward__no' + (villages ? ' ward__no--name' : w === 'mixed' ? ' ward__no--sm' : '')}>{w === 'mixed' ? 'Mixed' : w}</span>
                    <span className="ward__label"><Icon n="users" s={12} w={2.2} />{fmt(total)}</span>
                    <span className="ward__bar"><i style={{ width: total ? (reg * 100) / total + '%' : 0 }} /></span>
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
